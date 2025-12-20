import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import { User } from '../../shared/types/authTypes';
import { sanitizeUser } from '../../shared/utils/user';
import { generateSignedUrl } from '../../shared/utils/s3';
import { cache, cacheKeys } from '../../shared/utils/cache';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const USERS_TABLE = process.env.USERS_TABLE;

export const getUserById = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).userId; // Set by auth middleware

    if (!userId) {
      res.status(401).json({ error: 'Unauthorized - userId not found' });
      return;
    }

    // Check cache first
    const cacheKey = cacheKeys.user(userId);
    const cached = cache.get(cacheKey);
    if (cached) {
      console.log(`Cache HIT: ${cacheKey}`);
      res.json(cached);
      return;
    }
    console.log(`Cache MISS: ${cacheKey}`);

    const result = await docClient.send(
      new GetCommand({
        TableName: USERS_TABLE!,
        Key: { userId },
      })
    );

    if (!result.Item) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const user = result.Item as User;

    // Generate signed URL for profile image if assetId exists
    let assetUrl = null;
    if (user.assetId) {
      assetUrl = await generateSignedUrl(user.assetId, 7200); // 2 hours
    }

    const sanitizedUser = sanitizeUser(user);

    const response = {
      user: {
        ...sanitizedUser,
        s3Url: user.s3Url || null,
        assetUrl,
      },
    };

    // Cache the response
    cache.set(cacheKey, response);

    res.json(response);
  } catch (error) {
    console.error('Error in getUserById:', error);
    res.status(500).json({ error: 'Could not retrieve user' });
  }
};
