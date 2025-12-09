import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import { User } from '../../shared/types/authTypes';
import { sanitizeUser } from '../../shared/utils/user';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const USERS_TABLE = process.env.USERS_TABLE;

export const getUserById = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId } = req.params;

    const result = await docClient.send(
      new GetCommand({
        TableName: USERS_TABLE!,
        Key: { userId },
      })
    );

    if (!result.Item) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const user = result.Item as User;

    res.json({
      user: sanitizeUser(user),
    });
  } catch (error) {
    console.error('Error in getUserById:', error);
    res.status(500).json({ error: 'Could not retrieve user' });
  }
};
