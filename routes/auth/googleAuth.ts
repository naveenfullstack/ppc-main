import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, ScanCommand, PutCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { randomUUID } from 'crypto';
import jwt from 'jsonwebtoken';
import { User } from '../../shared/types/authTypes';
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

export const googleAuth = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, firstName, lastName, googleId, profileImage, rememberMe = false } = req.body;

    // Validation
    if (!email || !googleId) {
      res.status(400).json({
        error: 'Email and googleId are required',
      });
      return;
    }

    // Check if user already exists
    const checkParams = {
      TableName: USERS_TABLE!,
      FilterExpression: 'email = :email',
      ExpressionAttributeValues: {
        ':email': email,
      },
    };

    const result = await docClient.send(new ScanCommand(checkParams));
    const timestamp = new Date().toISOString();

    if (result.Items && result.Items.length > 0) {
      // User exists - perform login
      const user = result.Items[0] as User;

      // Update last login and profile image if changed
      const updateExpression = 'SET lastLogin = :lastLogin, lastUpdated = :lastUpdated' +
        (profileImage && profileImage !== user.profileImage ? ', profileImage = :profileImage' : '');

      const expressionAttributeValues: any = {
        ':lastLogin': timestamp,
        ':lastUpdated': timestamp,
      };

      if (profileImage && profileImage !== user.profileImage) {
        expressionAttributeValues[':profileImage'] = profileImage;
      }

      await docClient.send(
        new UpdateCommand({
          TableName: USERS_TABLE!,
          Key: { userId: user.userId },
          UpdateExpression: updateExpression,
          ExpressionAttributeValues: expressionAttributeValues,
        })
      );

      // Update user object with new profile image if changed
      const updatedUser = {
        ...user,
        lastLogin: timestamp,
        ...(profileImage && profileImage !== user.profileImage && { profileImage })
      };

      // Check if two-step authentication is enabled
      if (updatedUser.twoStepEnabled === true) {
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
            firstName: updatedUser.firstName,
          });

          await sendEmail({
            to: updatedUser.email,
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
        if (updatedUser.assetId) {
          assetUrl = await generateSignedUrl(updatedUser.assetId, 604800); // 7 days
        }

        const sanitizedUser = sanitizeUser(updatedUser);

        res.json({
          message: 'Login successful',
          token,
          user: {
            ...sanitizedUser,
            s3Url: updatedUser.s3Url || null,
            assetUrl: assetUrl,
          },
        });
      }
    } else {
      // User doesn't exist - perform signup
      const userId = randomUUID();

      const newUser: User = {
        userId,
        firstName: firstName || '',
        lastName: lastName || '',
        email,
        password: '', // Empty password for Google auth users
        oldPasswords: [],
        workspaces: [],
        createdAt: timestamp,
        lastUpdated: timestamp,
        lastLogin: timestamp,
        googleAuth: true,
        profileImage: profileImage || '',
        newAccount: true,
        isBlocked: false,
        isGoogleAuth: true,
        otpExpiresAt: '',
        address: '',
        city: '',
        country: '',
        zipCode: '',
        contactNumber: '',
      };

      // Save to DynamoDB
      await docClient.send(
        new PutCommand({
          TableName: USERS_TABLE!,
          Item: newUser,
        })
      );

      // Check if two-step authentication is enabled
      if (newUser.twoStepEnabled === true) {
        // Generate OTP
        const otp = generateOTP();
        const otpExpiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString(); // 15 minutes

        // Save OTP in user table
        await docClient.send(
          new UpdateCommand({
            TableName: USERS_TABLE!,
            Key: { userId: newUser.userId },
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
            firstName: newUser.firstName,
          });

          await sendEmail({
            to: newUser.email,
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
            userId: newUser.userId,
            email: newUser.email,
            temporary: true,
          },
          JWT_SECRET,
          { expiresIn: '15m' }
        );

        res.status(201).json({
          message: 'User created successfully. OTP sent to your email',
          twoStepEnabled: true,
          tempToken,
        });
      } else {
        // Generate JWT token with expiration based on rememberMe
        const tokenExpiration = rememberMe === true ? '30d' : '1d';
        const token = generateToken(userId, email, tokenExpiration);

        // Generate signed URL for profile image if assetId exists
        let assetUrl = null;
        if (newUser.assetId) {
          assetUrl = await generateSignedUrl(newUser.assetId, 604800); // 7 days
        }

        const sanitizedUser = sanitizeUser(newUser);

        res.status(201).json({
          message: 'User created successfully',
          token,
          user: {
            ...sanitizedUser,
            s3Url: newUser.s3Url || null,
            assetUrl: assetUrl,
          },
          workspaces: [],
        });
      }
    }
  } catch (error) {
    console.error('Error in googleAuth:', error);
    res.status(500).json({ error: 'Could not authenticate with Google' });
  }
};