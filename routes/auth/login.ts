import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, ScanCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import bcrypt from 'bcryptjs';
import { User, LoginRequest } from './types';
import { generateToken, sanitizeUser } from './controller';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const USERS_TABLE = process.env.USERS_TABLE;export const login = async (req: Request, res: Response): Promise<void> => {
    try {
        const { username, password }: LoginRequest = req.body;

        if (!username || !password) {
            res.status(400).json({ error: 'Username and password are required' });
            return;
        }

        // Find user by username or email
        const params = {
            TableName: USERS_TABLE!,
            FilterExpression: 'username = :identifier OR email = :identifier',
            ExpressionAttributeValues: {
                ':identifier': username,
            },
        };

        const result = await docClient.send(new ScanCommand(params));

        if (!result.Items || result.Items.length === 0) {
            res.status(401).json({ error: 'Invalid credentials' });
            return;
        }

        const user = result.Items[0] as User;

        // Verify password
        const isPasswordValid = await bcrypt.compare(password, user.password);

        if (!isPasswordValid) {
            res.status(401).json({ error: 'Invalid credentials' });
            return;
        }

        // Update last login
        const timestamp = new Date().toISOString();
        await docClient.send(
            new UpdateCommand({
                TableName: USERS_TABLE!,
                Key: { userId: user.userId },
                UpdateExpression: 'SET lastLogin = :lastLogin, lastUpdated = :lastUpdated',
                ExpressionAttributeValues: {
                    ':lastLogin': timestamp,
                    ':lastUpdated': timestamp,
                },
            })
        );

        // Generate JWT token
        const token = generateToken(user.userId, user.email, user.username);

        res.json({
            message: 'Login successful',
            token,
            user: sanitizeUser({ ...user, lastLogin: timestamp }),
        });
    } catch (error) {
        console.error('Error in login:', error);
        res.status(500).json({ error: 'Could not login' });
    }
};
