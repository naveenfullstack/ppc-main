import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, ScanCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import jwt from 'jsonwebtoken';
import { User } from '../../shared/types/authTypes';
import { sendEmail } from '../../shared/utils/ses';
import { getPasswordResetOTPTemplate } from '../../shared/emailTemplates/passwordResetOTP';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const USERS_TABLE = process.env.USERS_TABLE;
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
    throw new Error('JWT_SECRET environment variable is not set');
}

// Generate 6-digit OTP
const generateOTP = (): string => {
    return Math.floor(100000 + Math.random() * 900000).toString();
};

export const forgotPassword = async (req: Request, res: Response): Promise<void> => {
    try {
        const { email } = req.body;

        // Validate email
        if (!email) {
            res.status(400).json({ error: 'Email is required' });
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
            // Don't reveal if email exists or not for security
            res.status(200).json({
                message: 'If the email exists, an OTP has been sent to your email address'
            });
            return;
        }

        const user = result.Items[0] as User;

        // Check if user is Google Auth user
        if (user.isGoogleAuth) {
            res.status(400).json({
                error: 'Cannot reset password for Google authenticated accounts. Please sign in with Google.'
            });
            return;
        }

        // Generate 6-digit OTP
        const otp = generateOTP();
        const timestamp = new Date().toISOString();
        const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString(); // 15 minutes from now

        // Save OTP in user table
        await docClient.send(
            new UpdateCommand({
                TableName: USERS_TABLE!,
                Key: { userId: user.userId },
                UpdateExpression: 'SET otp = :otp, otpCreatedAt = :createdAt, otpExpiresAt = :expiresAt, lastUpdated = :lastUpdated',
                ExpressionAttributeValues: {
                    ':otp': otp,
                    ':createdAt': timestamp,
                    ':expiresAt': expiresAt,
                    ':lastUpdated': timestamp,
                },
            })
        );

        // Send OTP email
        try {
            const { subject, htmlBody, textBody } = getPasswordResetOTPTemplate({
                otp,
                firstName: user.firstName,
            });

            await sendEmail({
                to: user.email,
                subject,
                htmlBody,
                textBody,
            });
        } catch (emailError) {
            console.error('Failed to send OTP email:', emailError);
            res.status(500).json({ error: 'Failed to send OTP email' });
            return;
        }

        // Generate reset token (JWT) valid for 15 minutes
        const resetToken = jwt.sign(
            {
                userId: user.userId,
                purpose: 'password-reset',
                createdAt: timestamp,
                expiresAt: expiresAt,
            },
            JWT_SECRET,
            { expiresIn: '15m' }
        );

        res.json({
            message: 'OTP has been sent to your email address',
            resetToken,
        });
    } catch (error) {
        console.error('Error in forgotPassword:', error);
        res.status(500).json({ error: 'Could not process password reset request' });
    }
};
