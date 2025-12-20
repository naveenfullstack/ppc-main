import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, ScanCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import bcrypt from 'bcryptjs';
import { User, LoginRequest } from '../../shared/types/authTypes';
import { generateToken } from '../../shared/utils/jwt';
import { sanitizeUser } from '../../shared/utils/user';
import { generateSignedUrl } from '../../shared/utils/s3';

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

        // Generate signed URL for profile image if assetId exists
        let assetUrl = null;
        if (user.assetId) {
            console.log(`Generating asset URL for user ${user.userId}, assetId: ${user.assetId}`);
            assetUrl = await generateSignedUrl(user.assetId, 604800); // 7 days
            console.log(`Asset URL generated: ${assetUrl ? 'Success' : 'Failed (null)'}`);
        }

        const sanitizedUser = sanitizeUser({ ...user, lastLogin: timestamp });

        const responseUser = {
            ...sanitizedUser,
            s3Url: user.s3Url || null,
            assetUrl: assetUrl,
        };

        console.log('Response user object:', JSON.stringify(responseUser, null, 2));

        res.json({
            message: 'Login successful',
            token,
            user: responseUser,
        });
    } catch (error) {
        console.error('Error in login:', error);
        res.status(500).json({ error: 'Could not login' });
    }
};
