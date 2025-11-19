import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, ScanCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { randomUUID } from 'crypto';
import bcrypt from 'bcryptjs';
import { User, SignupRequest } from './types';
import { generateToken, sanitizeUser } from './controller';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const USERS_TABLE = process.env.USERS_TABLE;

export const signup = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      firstName,
      lastName,
      email,
      username,
      password,
    }: SignupRequest = req.body;

    // Validation
    if (!firstName || !lastName || !email || !username || !password) {
      res.status(400).json({
        error: 'firstName, lastName, email, username, and password are required',
      });
      return;
    }

    // Check if user already exists
    const checkParams = {
      TableName: USERS_TABLE!,
      FilterExpression: 'username = :username OR email = :email',
      ExpressionAttributeValues: {
        ':username': username,
        ':email': email,
      },
    };

    const existingUser = await docClient.send(new ScanCommand(checkParams));
    if (existingUser.Items && existingUser.Items.length > 0) {
      res.status(409).json({ error: 'Username or email already exists' });
      return;
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);
    const userId = randomUUID();
    const timestamp = new Date().toISOString();

    const newUser: User = {
        userId,
        firstName,
        lastName,
        email,
        username,
        password: hashedPassword,
        oldPasswords: [],
        createdAt: timestamp,
        lastUpdated: timestamp,
    };

    // Save to DynamoDB
    await docClient.send(
      new PutCommand({
        TableName: USERS_TABLE!,
        Item: newUser,
      })
    );

    // Generate JWT token
    const token = generateToken(userId, email, username);

    res.status(201).json({
      message: 'User created successfully',
      token,
      user: sanitizeUser(newUser),
    });
  } catch (error) {
    console.error('Error in signup:', error);
    res.status(500).json({ error: 'Could not create user' });
  }
};
