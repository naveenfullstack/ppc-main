import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  ScanCommand,
  PutCommand,
} from '@aws-sdk/lib-dynamodb';
import { randomUUID } from 'crypto';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const USERS_TABLE = process.env.USERS_TABLE;

export class HelloController {
  async getHello(_req: Request, res: Response): Promise<void> {
    try {
      res.json({
        message: 'Hello from PPC Auth APII!',
        timestamp: new Date().toISOString(),
        jwtExpiresIn: process.env.JWT_EXPIRES_IN,
      });
    } catch (error) {
      console.error('Error in getHello:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  async getAllUsers(_req: Request, res: Response): Promise<void> {
    try {
      const command = new ScanCommand({
        TableName: USERS_TABLE!,
      });

      const { Items } = await docClient.send(command);
      res.json({
        users: Items || [],
        count: Items?.length || 0,
      });
    } catch (error) {
      console.error('Error in getAllUsers:', error);
      res.status(500).json({ error: 'Could not retrieve users' });
    }
  }

  async createUser(req: Request, res: Response): Promise<void> {
    try {
      const { name, email } = req.body;

      if (!name || typeof name !== 'string') {
        res.status(400).json({ error: '"name" is required and must be a string' });
        return;
      }

      if (!email || typeof email !== 'string') {
        res.status(400).json({ error: '"email" is required and must be a string' });
        return;
      }

      const userId = randomUUID();
      const timestamp = new Date().toISOString();

      const params = {
        TableName: USERS_TABLE!,
        Item: {
          userId,
          name,
          email,
          createdAt: timestamp,
          updatedAt: timestamp,
        },
      };

      const command = new PutCommand(params);
      await docClient.send(command);

      res.status(201).json({
        message: 'User created successfully',
        user: params.Item,
      });
    } catch (error) {
      console.error('Error in createUser:', error);
      res.status(500).json({ error: 'Could not create user' });
    }
  }
}
