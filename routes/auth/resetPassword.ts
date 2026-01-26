import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../../shared/types/authTypes';
import { sendEmail } from '../../shared/utils/ses';
import { getPasswordChangedTemplate } from '../../shared/emailTemplates/passwordChanged';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const USERS_TABLE = process.env.USERS_TABLE;
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
    throw new Error('JWT_SECRET environment variable is not set');
}

interface VerifiedTokenPayload {
    userId: string;
    purpose: string;
    createdAt: string;
}

export const resetPassword = async (req: Request, res: Response): Promise<void> => {
    try {
        const { verifiedToken, password } = req.body;

        // Validate input
        if (!verifiedToken || !password) {
            res.status(400).json({ error: 'Verified token and password are required' });
            return;
        }

        // Validate password strength
        if (password.length < 8) {
            res.status(400).json({ error: 'Password must be at least 8 characters long' });
            return;
        }

        // Verify and decode the verified token
        let decoded: VerifiedTokenPayload;
        try {
            decoded = jwt.verify(verifiedToken, JWT_SECRET) as VerifiedTokenPayload;
        } catch (error) {
            res.status(401).json({ error: 'Invalid or expired verified token' });
            return;
        }

        // Verify token purpose
        if (decoded.purpose !== 'password-reset-verified') {
            res.status(401).json({ error: 'Invalid verified token. Please verify OTP first.' });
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

        // Check if user is Google Auth user
        if (user.isGoogleAuth) {
            res.status(400).json({
                error: 'Cannot reset password for Google authenticated accounts. Please sign in with Google.'
            });
            return;
        }

        // Check if new password matches any old passwords
        const oldPasswords = user.oldPasswords || [];
        for (const oldPassword of oldPasswords) {
            const isOldPassword = await bcrypt.compare(password, oldPassword);
            if (isOldPassword) {
                res.status(400).json({ error: 'Cannot use a previously used password. Please choose a different password.' });
                return;
            }
        }

        // Check if new password is same as current password
        if (user.password) {
            const isSamePassword = await bcrypt.compare(password, user.password);
            if (isSamePassword) {
                res.status(400).json({ error: 'New password cannot be the same as your current password.' });
                return;
            }
        }

        // Hash the new password
        const hashedPassword = await bcrypt.hash(password, 10);
        const timestamp = new Date().toISOString();

        // Add current password to old passwords array
        const updatedOldPasswords = user.password ? [...oldPasswords, user.password] : oldPasswords;

        // Update password, add old password to array, and remove OTP fields
        await docClient.send(
            new UpdateCommand({
                TableName: USERS_TABLE!,
                Key: { userId: user.userId },
                UpdateExpression: 'SET password = :password, oldPasswords = :oldPasswords, lastUpdated = :lastUpdated REMOVE otp, otpCreatedAt, otpExpiresAt',
                ExpressionAttributeValues: {
                    ':password': hashedPassword,
                    ':oldPasswords': updatedOldPasswords,
                    ':lastUpdated': timestamp,
                },
            })
        );

        // Send confirmation email
        try {
            const { subject, htmlBody, textBody } = getPasswordChangedTemplate({
                firstName: user.firstName,
            });

            await sendEmail({
                to: user.email,
                subject,
                htmlBody,
                textBody,
            });
        } catch (emailError) {
            console.error('Failed to send password changed email:', emailError);
            // Don't fail the request if email fails
        }

        res.json({
            message: 'Password has been reset successfully',
        });
    } catch (error) {
        console.error('Error in resetPassword:', error);
        res.status(500).json({ error: 'Could not reset password' });
    }
};
