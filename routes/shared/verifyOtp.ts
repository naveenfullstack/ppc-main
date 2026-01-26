import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import jwt from 'jsonwebtoken';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const USERS_TABLE = process.env.USERS_TABLE;
const JWT_SECRET = process.env.JWT_SECRET || 'default-secret-key';

export const verifyOtp = async (req: Request, res: Response): Promise<void> => {
    try {
        // Get userId from authenticated token (set by authenticateToken middleware)
        const userId = (req as any).userId;

        if (!userId) {
            res.status(401).json({ error: 'Authentication required' });
            return;
        }

        const { otp } = req.body;

        // Validate OTP
        if (!otp) {
            res.status(400).json({ error: 'OTP is required' });
            return;
        }

        // Get user from database using userId
        const getUserParams = {
            TableName: USERS_TABLE!,
            Key: { userId },
        };

        const result = await docClient.send(new GetCommand(getUserParams));

        if (!result.Item) {
            res.status(404).json({ error: 'User not found' });
            return;
        }

        const user = result.Item;

        // Check if OTP exists
        if (!user.otp) {
            res.status(400).json({ error: 'No OTP found. Please request a new OTP.' });
            return;
        }

        // Check if OTP has expired
        const now = new Date();
        const expiresAt = new Date(user.otpExpiresAt);

        if (now > expiresAt) {
            res.status(400).json({ 
                error: 'OTP has expired',
                message: 'Please request a new OTP.'
            });
            return;
        }

        // Verify OTP
        if (user.otp !== otp) {
            res.status(400).json({ error: 'Invalid OTP' });
            return;
        }

        // Clear OTP from user record after successful verification
        const timestamp = new Date().toISOString();
        await docClient.send(
            new UpdateCommand({
                TableName: USERS_TABLE!,
                Key: { userId: user.userId },
                UpdateExpression: 'REMOVE otp, otpCreatedAt, otpExpiresAt SET otpVerifiedAt = :verifiedAt, lastUpdated = :lastUpdated',
                ExpressionAttributeValues: {
                    ':verifiedAt': timestamp,
                    ':lastUpdated': timestamp,
                },
            })
        );

        // Generate JWT token with OTP verification claim
        const token = jwt.sign(
            {
                userId: user.userId,
                email: user.email,
                otpVerified: true,
                verifiedAt: timestamp,
            },
            JWT_SECRET,
            { expiresIn: '7d' } // Token valid for 7 days
        );

        res.json({
            message: 'OTP verified successfully',
            token,
        });
    } catch (error) {
        console.error('Error in verifyOtp:', error);
        res.status(500).json({ error: 'Could not verify OTP' });
    }
};
