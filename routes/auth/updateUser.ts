import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import bcrypt from 'bcryptjs';
import { User, UpdateUserRequest } from '../../shared/types/authTypes';
import { sanitizeUser } from '../../shared/utils/user';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const USERS_TABLE = process.env.USERS_TABLE;

export const updateUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId } = req.params;
    const updates: UpdateUserRequest = req.body;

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

    if (updates.email) {
      updateExpression += ', email = :email';
      expressionAttributeValues[':email'] = updates.email;
    }

    // Handle password update
    if (updates.password) {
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

    res.json({
      message: 'User updated successfully',
      user: sanitizeUser(updatedUser.Item as User),
    });
  } catch (error) {
    console.error('Error in updateUser:', error);
    res.status(500).json({ error: 'Could not update user' });
  }
};
