import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, DeleteCommand } from '@aws-sdk/lib-dynamodb';
import { invalidateUserCache, invalidateAllUsersCache } from '../../shared/utils/cache';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const USERS_TABLE = process.env.USERS_TABLE;

export const deleteUser = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = (req as any).userId; // Set by auth middleware

        if (!userId) {
            res.status(401).json({ error: 'Unauthorized - userId not found' });
            return;
        }

        // Check if user exists
        const existingUser = await docClient.send(
            new GetCommand({
                TableName: USERS_TABLE!,
                Key: { userId },
            })
        );

        if (!existingUser.Item) {
            res.status(404).json({ error: 'User not found' });
            return;
        }

        // Delete user
        await docClient.send(
            new DeleteCommand({
                TableName: USERS_TABLE!,
                Key: { userId },
            })
        );

        // Invalidate cache after user deletion
        invalidateUserCache(userId);
        invalidateAllUsersCache();

        res.json({
            message: 'User deleted successfully',
            userId,
        });
    } catch (error) {
        console.error('Error in deleteUser:', error);
        res.status(500).json({ error: 'Could not delete user' });
    }
};
