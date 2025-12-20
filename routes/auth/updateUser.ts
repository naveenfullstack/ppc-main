import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, UpdateCommand, ScanCommand } from '@aws-sdk/lib-dynamodb';
import bcrypt from 'bcryptjs';
import { User, UpdateUserRequest } from '../../shared/types/authTypes';
import { sanitizeUser } from '../../shared/utils/user';
import { generateSignedUrl } from '../../shared/utils/s3';
import { invalidateUserCache, invalidateAllUsersCache } from '../../shared/utils/cache';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const USERS_TABLE = process.env.USERS_TABLE;

export const updateUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).userId; // Set by auth middleware
    const updates: UpdateUserRequest = req.body;

    if (!userId) {
      res.status(401).json({ error: 'Unauthorized - userId not found' });
      return;
    }

    // Check if user exists
    const existingUser = await docClient.send(
      new GetCommand({
        TableName: USERS_TABLE!,
        Key: { userId },
      })
    );

    if (!existingUser.Item) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const user = existingUser.Item as User;
    const timestamp = new Date().toISOString();

    // Build update expression
    let updateExpression = 'SET lastUpdated = :lastUpdated';
    const expressionAttributeValues: any = {
      ':lastUpdated': timestamp,
    };
    const expressionAttributeNames: any = {};

    if (updates.firstName) {
      updateExpression += ', firstName = :firstName';
      expressionAttributeValues[':firstName'] = updates.firstName;
    }

    if (updates.lastName) {
      updateExpression += ', lastName = :lastName';
      expressionAttributeValues[':lastName'] = updates.lastName;
    }

    if (updates.assetId !== undefined) {
      updateExpression += ', assetId = :assetId';
      expressionAttributeValues[':assetId'] = updates.assetId;
    }

    if (updates.s3Url !== undefined) {
      updateExpression += ', s3Url = :s3Url';
      expressionAttributeValues[':s3Url'] = updates.s3Url;
    }

    // Handle email update - check if new email already exists
    if (updates.email && updates.email !== user.email) {
      // Check if new email already exists
      const emailCheckResult = await docClient.send(
        new ScanCommand({
          TableName: USERS_TABLE!,
          FilterExpression: 'email = :email',
          ExpressionAttributeValues: {
            ':email': updates.email,
          },
        })
      );

      if (emailCheckResult.Items && emailCheckResult.Items.length > 0) {
        res.status(409).json({
          error: 'Email already exists',
          message: 'This email address is already associated with another account'
        });
        return;
      }

      updateExpression += ', email = :email';
      expressionAttributeValues[':email'] = updates.email;
    }

    // Handle password update - requires current password verification
    if (updates.password) {
      // Check if currentPassword is provided
      if (!updates.currentPassword) {
        res.status(400).json({
          error: 'Current password required',
          message: 'Please provide your current password to change it'
        });
        return;
      }

      // Verify current password
      const isPasswordValid = await bcrypt.compare(updates.currentPassword, user.password);
      if (!isPasswordValid) {
        res.status(401).json({
          error: 'Invalid current password',
          message: 'The current password you provided is incorrect'
        });
        return;
      }

      const hashedPassword = await bcrypt.hash(updates.password, 10);
      updateExpression += ', #password = :password, oldPasswords = :oldPasswords';
      expressionAttributeValues[':password'] = hashedPassword;
      expressionAttributeValues[':oldPasswords'] = [
        ...user.oldPasswords,
        user.password,
      ];
      expressionAttributeNames['#password'] = 'password';
    }

    // Update user
    await docClient.send(
      new UpdateCommand({
        TableName: USERS_TABLE!,
        Key: { userId },
        UpdateExpression: updateExpression,
        ExpressionAttributeValues: expressionAttributeValues,
        ExpressionAttributeNames:
          Object.keys(expressionAttributeNames).length > 0
            ? expressionAttributeNames
            : undefined,
      })
    );

    // Fetch updated user
    const updatedUser = await docClient.send(
      new GetCommand({
        TableName: USERS_TABLE!,
        Key: { userId },
      })
    );

    const updatedUserData = updatedUser.Item as User;

    // Generate signed URL for profile image if assetId exists
    let assetUrl = null;
    if (updatedUserData.assetId) {
      assetUrl = await generateSignedUrl(updatedUserData.assetId, 7200); // 2 hours
    }

    const sanitizedUser = sanitizeUser(updatedUserData);

    // Invalidate cache after user update
    invalidateUserCache(userId);
    invalidateAllUsersCache();

    res.json({
      message: 'User updated successfully',
      user: {
        ...sanitizedUser,
        assetUrl,
      },
    });
  } catch (error) {
    console.error('Error in updateUser:', error);
    res.status(500).json({ error: 'Could not update user' });
  }
};
