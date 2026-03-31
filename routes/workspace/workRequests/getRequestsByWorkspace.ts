import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, QueryCommand } from '@aws-sdk/lib-dynamodb';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const WORK_REQUESTS_TABLE = process.env.WORK_REQUESTS_TABLE;

export const getRequestsByWorkspace = async (req: Request, res: Response): Promise<void> => {
  try {
    const { workspaceId } = req.query;

    if (!workspaceId) {
      res.status(400).json({ error: 'workspaceId is required' });
      return;
    }

    // Get all work requests for the specified workspace
    const result = await docClient.send(new QueryCommand({
      TableName: WORK_REQUESTS_TABLE!,
      IndexName: 'WorkspaceIdIndex',
      KeyConditionExpression: 'workspaceId = :workspaceId',
      ExpressionAttributeValues: {
        ':workspaceId': workspaceId,
      },
    }));

    res.status(200).json({ 
      workRequests: result.Items || [],
      count: result.Count || 0,
    });
  } catch (error) {
    console.error('Error getting work requests by workspace:', error);
    res.status(500).json({ error: 'Failed to get work requests' });
  }
};
