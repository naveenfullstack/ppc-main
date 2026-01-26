import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import jwt from 'jsonwebtoken';
import { User } from '../../shared/types/authTypes';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const USERS_TABLE = process.env.USERS_TABLE;
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
    throw new Error('JWT_SECRET environment variable is not set');
}

interface ResetTokenPayload {
    userId: string;
    purpose: string;
    createdAt: string;
    expiresAt: string;
}

export const restPasswordOtp = async (req: Request, res: Response): Promise<void> => {
    try {
        const { resetToken, otp } = req.body;

        // Validate input
        if (!resetToken || !otp) {
            res.status(400).json({ error: 'Reset token and OTP are required' });
            return;
        }

        // Verify and decode the reset token
        let decoded: ResetTokenPayload;
        try {
            decoded = jwt.verify(resetToken, JWT_SECRET) as ResetTokenPayload;
        } catch (error) {
            res.status(401).json({ error: 'Invalid or expired reset token' });
            return;
        }

        // Verify token purpose
        if (decoded.purpose !== 'password-reset') {
            res.status(401).json({ error: 'Invalid reset token' });
            return;
        }

        // Get user from database
        const getUserResult = await docClient.send(
            new GetCommand({
                TableName: USERS_TABLE!,
                Key: { userId: decoded.userId },
            })
        );

        if (!getUserResult.Item) {
            res.status(404).json({ error: 'User not found' });
            return;
        }

        const user = getUserResult.Item as User;

        // Check if OTP exists
        if (!user.otp) {
            res.status(400).json({ error: 'No OTP found. Please request a new password reset.' });
            return;
        }

        // Check if OTP has expired
        if (user.otpExpiresAt) {
            const expirationTime = new Date(user.otpExpiresAt).getTime();
            const currentTime = new Date().getTime();

            if (currentTime > expirationTime) {
                res.status(400).json({ error: 'OTP has expired. Please request a new password reset.' });
                return;
            }
        }

        // Verify OTP matches
        if (user.otp !== otp) {
            res.status(400).json({ error: 'Invalid OTP' });
            return;
        }

        // Generate a verified token for password reset (valid for 10 minutes)
        const timestamp = new Date().toISOString();
        const verifiedToken = jwt.sign(
            {
                userId: user.userId,
                purpose: 'password-reset-verified',
                createdAt: timestamp,
            },
            JWT_SECRET,
            { expiresIn: '10m' }
        );

        res.json({
            message: 'OTP verified successfully',
            verifiedToken,
        });
    } catch (error) {
        console.error('Error in restPasswordOtp:', error);
        res.status(500).json({ error: 'Could not verify OTP' });
    }
};
