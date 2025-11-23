import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, ScanCommand } from '@aws-sdk/lib-dynamodb';
import { User } from '../../shared/types/authTypes';
import { sanitizeUser } from '../../shared/utils/user';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const USERS_TABLE = process.env.USERS_TABLE;

export const getAllUsers = async (_req: Request, res: Response): Promise<void> => {
  try {
    const result = await docClient.send(
      new ScanCommand({
        TableName: USERS_TABLE!,
      })
    );

    const users = (result.Items as User[]) || [];
    const sanitizedUsers = users.map((user) => sanitizeUser(user));

    res.json({
      users: sanitizedUsers,
      count: sanitizedUsers.length,
    });
  } catch (error) {
    console.error('Error in getAllUsers:', error);
    res.status(500).json({ error: 'Could not retrieve users' });
  }
};
