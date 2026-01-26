import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User, UpdateUserRequest } from '../../shared/types/authTypes';
import { sanitizeUser } from '../../shared/utils/user';
import { generateSignedUrl } from '../../shared/utils/s3';
import { invalidateUserCache, invalidateAllUsersCache } from '../../shared/utils/cache';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const USERS_TABLE = process.env.USERS_TABLE;
const JWT_SECRET = process.env.JWT_SECRET || 'default-secret-key';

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

    // Handle twoStepEnabled update
    if (updates.twoStepEnabled !== undefined) {
      // If changing from true to false, require OTP verification token
      if (user.twoStepEnabled === true && updates.twoStepEnabled === false) {
        const { verifyToken } = req.body;

        if (!verifyToken) {
          res.status(400).json({
            error: 'Verification token required',
            message: 'Please provide a verification token to disable two-step authentication'
          });
          return;
        }

        try {
          // Verify the token using the same method as authenticateToken middleware
          const decoded = jwt.verify(verifyToken, JWT_SECRET) as any;

          // Validate that the token belongs to this user
          if (decoded.userId !== userId) {
            res.status(403).json({
              error: 'Invalid verification token',
              message: 'The verification token does not match the current user'
            });
            return;
          }

          // Check if OTP was verified
          if (!decoded.otpVerified) {
            res.status(403).json({
              error: 'OTP not verified',
              message: 'Please verify your OTP before disabling two-step authentication'
            });
            return;
          }
        } catch (err) {
          if (err instanceof jwt.TokenExpiredError) {
            res.status(403).json({
              error: 'Verification token expired',
              message: 'Your verification token has expired. Please request a new OTP.',
              expiredAt: err.expiredAt
            });
            return;
          } else if (err instanceof jwt.JsonWebTokenError) {
            res.status(403).json({
              error: 'Invalid verification token',
              message: 'The provided verification token is invalid or malformed'
            });
            return;
          } else {
            throw err;
          }
        }
      }

      updateExpression += ', twoStepEnabled = :twoStepEnabled';
      expressionAttributeValues[':twoStepEnabled'] = updates.twoStepEnabled;
    }

    // Email is not editable
    if (updates.email && updates.email !== user.email) {
      res.status(400).json({
        error: 'Email cannot be changed',
        message: 'Email address cannot be modified'
      });
      return;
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

      // Check if new password matches any old passwords
      const oldPasswords = user.oldPasswords || [];
      for (const oldPassword of oldPasswords) {
        const isOldPassword = await bcrypt.compare(updates.password, oldPassword);
        if (isOldPassword) {
          res.status(400).json({
            error: 'Cannot use a previously used password',
            message: 'Please choose a different password that you have not used before'
          });
          return;
        }
      }

      // Check if new password is same as current password
      const isSamePassword = await bcrypt.compare(updates.password, user.password);
      if (isSamePassword) {
        res.status(400).json({
          error: 'New password cannot be the same as current password',
          message: 'Please choose a different password'
        });
        return;
      }

      const hashedPassword = await bcrypt.hash(updates.password, 10);
      updateExpression += ', #password = :password, oldPasswords = :oldPasswords';
      expressionAttributeValues[':password'] = hashedPassword;
      expressionAttributeValues[':oldPasswords'] = [
        ...oldPasswords,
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
