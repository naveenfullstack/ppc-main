import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, ScanCommand } from '@aws-sdk/lib-dynamodb';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const WORK_REQUESTS_TABLE = process.env.WORK_REQUESTS_TABLE;

export const getAllRequests = async (_req: Request, res: Response): Promise<void> => {
  try {
    const result = await docClient.send(new ScanCommand({
      TableName: WORK_REQUESTS_TABLE!,
    }));

    res.status(200).json({ 
      workRequests: result.Items || [],
      count: result.Count || 0,
    });
  } catch (error) {
    console.error('Error getting all work requests:', error);
    res.status(500).json({ error: 'Failed to get all work requests' });
  }
};
