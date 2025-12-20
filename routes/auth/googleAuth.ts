import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, ScanCommand, PutCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { randomUUID } from 'crypto';
import { User } from '../../shared/types/authTypes';
import { generateToken } from '../../shared/utils/jwt';
import { sanitizeUser } from '../../shared/utils/user';
import { generateSignedUrl } from '../../shared/utils/s3';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const USERS_TABLE = process.env.USERS_TABLE;

export const googleAuth = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, firstName, lastName, googleId, profileImage } = req.body;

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

      // Generate JWT token
      const token = generateToken(user.userId, user.email);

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
        isGoogleAuth: true
      };

      // Save to DynamoDB
      await docClient.send(
        new PutCommand({
          TableName: USERS_TABLE!,
          Item: newUser,
        })
      );

      // Generate JWT token
      const token = generateToken(userId, email);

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
  } catch (error) {
    console.error('Error in googleAuth:', error);
    res.status(500).json({ error: 'Could not authenticate with Google' });
  }
};