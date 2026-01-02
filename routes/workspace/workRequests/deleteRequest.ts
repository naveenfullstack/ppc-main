import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, DeleteCommand, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const WORK_REQUESTS_TABLE = process.env.WORK_REQUESTS_TABLE;
const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE;

export const deleteRequest = async (req: Request, res: Response): Promise<void> => {
  try {
    const { requestId } = req.params;

    if (!requestId) {
      res.status(400).json({ error: 'requestId is required' });
      return;
    }

    // Check if work request exists
    const getResult = await docClient.send(new GetCommand({
      TableName: WORK_REQUESTS_TABLE!,
      Key: { requestId },
    }));

    if (!getResult.Item) {
      res.status(404).json({ error: 'Work request not found' });
      return;
    }

    const workspaceId = getResult.Item.workspaceId;

    await docClient.send(new DeleteCommand({
      TableName: WORK_REQUESTS_TABLE!,
      Key: { requestId },
    }));

    // Remove requestId from workspace's requests array
    if (workspaceId) {
      const workspaceResult = await docClient.send(new GetCommand({
        TableName: WORKSPACE_TABLE!,
        Key: { workspaceId },
      }));

      if (workspaceResult.Item && workspaceResult.Item.requests) {
        const updatedRequests = workspaceResult.Item.requests.filter((id: string) => id !== requestId);
        
        await docClient.send(new UpdateCommand({
          TableName: WORKSPACE_TABLE!,
          Key: { workspaceId },
          UpdateExpression: 'SET requests = :requests',
          ExpressionAttributeValues: {
            ':requests': updatedRequests,
          },
        }));
      }
    }

    res.status(200).json({ 
      message: 'Work request deleted successfully',
      requestId,
    });
  } catch (error) {
    console.error('Error deleting work request:', error);
    res.status(500).json({ error: 'Failed to delete work request' });
  }
};
