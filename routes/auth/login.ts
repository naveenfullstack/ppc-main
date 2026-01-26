import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, ScanCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User, LoginRequest } from '../../shared/types/authTypes';
import { generateToken } from '../../shared/utils/jwt';
import { sanitizeUser } from '../../shared/utils/user';
import { generateSignedUrl } from '../../shared/utils/s3';
import { sendEmail } from '../../shared/utils/ses';
import { getSendOTPTemplate } from '../../shared/emailTemplates/sendOTP';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const USERS_TABLE = process.env.USERS_TABLE;
const JWT_SECRET = process.env.JWT_SECRET || 'default-secret-key';

// Generate 6-digit OTP
const generateOTP = (): string => {
    return Math.floor(100000 + Math.random() * 900000).toString();
};

export const login = async (req: Request, res: Response): Promise<void> => {
    try {
        const { email, password, rememberMe = false }: LoginRequest = req.body;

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

        // Check if two-step authentication is enabled
        if (user.twoStepEnabled === true) {
            // Generate OTP
            const otp = generateOTP();
            const otpExpiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString(); // 15 minutes

            // Save OTP in user table
            await docClient.send(
                new UpdateCommand({
                    TableName: USERS_TABLE!,
                    Key: { userId: user.userId },
                    UpdateExpression: 'SET otp = :otp, otpCreatedAt = :createdAt, otpExpiresAt = :expiresAt',
                    ExpressionAttributeValues: {
                        ':otp': otp,
                        ':createdAt': timestamp,
                        ':expiresAt': otpExpiresAt,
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

            // Generate temporary token valid for 15 minutes
            const tempToken = jwt.sign(
                {
                    userId: user.userId,
                    email: user.email,
                    temporary: true,
                },
                JWT_SECRET,
                { expiresIn: '15m' }
            );

            res.json({
                message: 'OTP sent to your email',
                twoStepEnabled: true,
                tempToken,
            });
        } else {
            // Generate JWT token with expiration based on rememberMe
            const tokenExpiration = rememberMe === true ? '30d' : '1d';
            const token = generateToken(user.userId, user.email, tokenExpiration);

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
        }
    } catch (error) {
        console.error('Error in login:', error);
        res.status(500).json({ error: 'Could not login' });
    }
};
