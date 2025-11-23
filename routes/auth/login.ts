import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, ScanCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import bcrypt from 'bcryptjs';
import { User, LoginRequest } from '../../shared/types/authTypes';
import { generateToken } from '../../shared/utils/jwt';
import { sanitizeUser } from '../../shared/utils/user';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const USERS_TABLE = process.env.USERS_TABLE;export const login = async (req: Request, res: Response): Promise<void> => {
    try {
        const { email, password }: LoginRequest = req.body;

        if (!email || !password) {
            res.status(400).json({ error: 'Email and password are required' });
            return;
        }

        // Find user by email
        const params = {
            TableName: USERS_TABLE!,
            FilterExpression: 'email = :email',
            ExpressionAttributeValues: {
                ':email': email,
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
        const token = generateToken(user.userId, user.email);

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
