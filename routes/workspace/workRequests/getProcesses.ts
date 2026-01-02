import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const WORK_REQUESTS_TABLE = process.env.WORK_REQUESTS_TABLE;

export const getProcesses = async (req: Request, res: Response): Promise<void> => {
  try {
    const { requestId } = req.params;

    if (!requestId) {
      res.status(400).json({ error: 'requestId is required' });
      return;
    }

    // Get work request
    const result = await docClient.send(new GetCommand({
      TableName: WORK_REQUESTS_TABLE!,
      Key: { requestId },
    }));

    if (!result.Item) {
      res.status(404).json({ error: 'Work request not found' });
      return;
    }

    const processes = result.Item.process || [];

    res.status(200).json({
      requestId,
      processes,
    });
  } catch (error) {
    console.error('Error getting processes:', error);
    res.status(500).json({ error: 'Failed to get processes' });
  }
};
