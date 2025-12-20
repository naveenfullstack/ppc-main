import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, ScanCommand } from '@aws-sdk/lib-dynamodb';
import { User } from '../../shared/types/authTypes';
import { sanitizeUser } from '../../shared/utils/user';
import { generateSignedUrl } from '../../shared/utils/s3';
import { cache, cacheKeys } from '../../shared/utils/cache';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const USERS_TABLE = process.env.USERS_TABLE;

export const getAllUsers = async (_req: Request, res: Response): Promise<void> => {
  try {
    // Check cache first
    const cacheKey = cacheKeys.users();
    const cached = cache.get(cacheKey);
    if (cached) {
      console.log(`Cache HIT: ${cacheKey}`);
      res.json(cached);
      return;
    }
    console.log(`Cache MISS: ${cacheKey}`);

    const result = await docClient.send(
      new ScanCommand({
        TableName: USERS_TABLE!,
      })
    );

    const users = (result.Items as User[]) || [];

    // Generate signed URLs for profile images
    const usersWithProfileUrls = await Promise.all(
      users.map(async (user) => {
        let assetUrl = null;
        if (user.assetId) {
          assetUrl = await generateSignedUrl(user.assetId, 7200); // 2 hours
        }
        return {
          ...sanitizeUser(user),
          s3Url: user.s3Url || null,
          assetUrl,
        };
      })
    );

    const response = {
      users: usersWithProfileUrls,
      count: usersWithProfileUrls.length,
    };

    // Cache the response
    cache.set(cacheKey, response);

    res.json(response);
  } catch (error) {
    console.error('Error in getAllUsers:', error);
    res.status(500).json({ error: 'Could not retrieve users' });
  }
};
