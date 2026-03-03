import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, ScanCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { randomUUID } from 'crypto';
import bcrypt from 'bcryptjs';
import { User, SignupRequest } from '../../shared/types/authTypes';
import { generateToken } from '../../shared/utils/jwt';
import { sanitizeUser } from '../../shared/utils/user';
import { invalidateAllUsersCache } from '../../shared/utils/cache';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const USERS_TABLE = process.env.USERS_TABLE;

export const signup = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      firstName,
      lastName,
      email,
      password,
      country,
      contactNumber,
    }: SignupRequest = req.body;

    // Validation
    if (!firstName || !email || !password) {
      res.status(400).json({
        error: 'firstName, email, and password are required',
      });
      return;
    }

    // Check if user already exists
    const checkParams = {
      TableName: USERS_TABLE!,
      FilterExpression: 'email = :email',
      ExpressionAttributeValues: {
        ':email': email,
      },
    };

    const existingUser = await docClient.send(new ScanCommand(checkParams));
    if (existingUser.Items && existingUser.Items.length > 0) {
      res.status(409).json({ error: 'Email already exists' });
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
      password: hashedPassword,
      oldPasswords: [],
      workspaces: [],
      createdAt: timestamp,
      lastUpdated: timestamp,
      newAccount: true,
      isBlocked: false,
      otpExpiresAt: '',
      twoStepEnabled: false,
      address: '',
      city: '',
      country: country || '',
      zipCode: '',
      contactNumber: contactNumber || '',
    };

    // Save to DynamoDB
    await docClient.send(
      new PutCommand({
        TableName: USERS_TABLE!,
        Item: newUser,
      })
    );

    // Generate JWT token
    const token = generateToken(userId, email);

    // Invalidate all users cache after signup
    invalidateAllUsersCache();

    res.status(201).json({
      message: 'User created successfully',
      token,
      userId,
      user: sanitizeUser(newUser),
      workspaces: [],
    });
  } catch (error) {
    console.error('Error in signup:', error);
    res.status(500).json({ error: 'Could not create user' });
  }
};
