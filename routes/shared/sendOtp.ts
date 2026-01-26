import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { sendEmail } from '../../shared/utils/ses';
import { getSendOTPTemplate } from '../../shared/emailTemplates/sendOTP';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const USERS_TABLE = process.env.USERS_TABLE;

// Generate 6-digit OTP
const generateOTP = (): string => {
    return Math.floor(100000 + Math.random() * 900000).toString();
};

export const sendOtp = async (req: Request, res: Response): Promise<void> => {
    try {
        // Get userId from authenticated token (set by authenticateToken middleware)
        const userId = (req as any).userId;

        if (!userId) {
            res.status(401).json({ error: 'Authentication required' });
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
            const { subject, htmlBody, textBody } = getSendOTPTemplate({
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

        res.json({
            message: 'OTP has been sent to your email address',
        });
    } catch (error) {
        console.error('Error in sendOtp:', error);
        res.status(500).json({ error: 'Could not process OTP request' });
    }
};
