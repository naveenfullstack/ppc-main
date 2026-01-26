import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import jwt from 'jsonwebtoken';
import { User } from '../../shared/types/authTypes';
import { generateToken } from '../../shared/utils/jwt';
import { sanitizeUser } from '../../shared/utils/user';
import { generateSignedUrl } from '../../shared/utils/s3';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const USERS_TABLE = process.env.USERS_TABLE;
const JWT_SECRET = process.env.JWT_SECRET || 'default-secret-key';

export const twoStepLogin = async (req: Request, res: Response): Promise<void> => {
    try {
        const { verifyToken, rememberMe = false } = req.body;

        // Validate verifyToken
        if (!verifyToken) {
            res.status(400).json({ error: 'Verification token is required' });
            return;
        }

        let decoded: any;

        try {
            // Verify the token
            decoded = jwt.verify(verifyToken, JWT_SECRET) as any;
        } catch (err) {
            if (err instanceof jwt.TokenExpiredError) {
                res.status(403).json({
                    error: 'Verification token expired',
                    message: 'Your verification token has expired. Please login again.',
                    expiredAt: err.expiredAt
                });
                return;
            } else if (err instanceof jwt.JsonWebTokenError) {
                res.status(403).json({
                    error: 'Invalid verification token',
                    message: 'The provided verification token is invalid or malformed'
                });
                return;
            } else {
                throw err;
            }
        }

        // Check if OTP was verified
        if (!decoded.otpVerified) {
            res.status(403).json({
                error: 'OTP not verified',
                message: 'Please verify your OTP before completing login'
            });
            return;
        }

        // Get user from database
        const getUserParams = {
            TableName: USERS_TABLE!,
            Key: { userId: decoded.userId },
        };

        const result = await docClient.send(new GetCommand(getUserParams));

        if (!result.Item) {
            res.status(404).json({ error: 'User not found' });
            return;
        }

        const user = result.Item as User;

        // Check if user is blocked
        if (user.isBlocked) {
            res.status(403).json({
                error: 'Account blocked',
                message: 'This account has been blocked. Please contact support.'
            });
            return;
        }

        // Generate new JWT token with expiration based on rememberMe
        const tokenExpiration = rememberMe === true ? '30d' : '1d';
        const token = generateToken(user.userId, user.email, tokenExpiration);

        // Generate signed URL for profile image if assetId exists
        let assetUrl = null;
        if (user.assetId) {
            console.log(`Generating asset URL for user ${user.userId}, assetId: ${user.assetId}`);
            assetUrl = await generateSignedUrl(user.assetId, 604800); // 7 days
            console.log(`Asset URL generated: ${assetUrl ? 'Success' : 'Failed (null)'}`);
        }

        const sanitizedUser = sanitizeUser(user);

        const responseUser = {
            ...sanitizedUser,
            s3Url: user.s3Url || null,
            assetUrl: assetUrl,
        };

        console.log('Two-step login successful for user:', user.userId);

        res.json({
            message: 'Login successful',
            token,
            user: responseUser,
        });
    } catch (error) {
        console.error('Error in twoStepLogin:', error);
        res.status(500).json({ error: 'Could not complete two-step login' });
    }
};
