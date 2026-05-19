import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { randomUUID } from 'crypto';
import { AddProcessBody, Process } from '../../../shared/types/workRequestTypes';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const WORK_REQUESTS_TABLE = process.env.WORK_REQUESTS_TABLE;

export const addProcess = async (req: Request, res: Response): Promise<void> => {
  try {
    const { requestId } = req.params;
    const body: AddProcessBody = req.body;

    if (!requestId) {
      res.status(400).json({ error: 'requestId is required' });
      return;
    }

    if (!body.name) {
      res.status(400).json({ error: 'Process name is required' });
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

    const timestamp = new Date().toISOString();
    const newProcess: Process = {
      processId: randomUUID(),
      name: body.name,
      createdDate: timestamp,
      lastUpdatedDate: timestamp,
      isCompleted: body.isCompleted || false,
      attachments: body.attachments || [],
      ...(body.url && { url: body.url }),
      ...(body.approvelRequired !== undefined && { approvelRequired: body.approvelRequired }),
      ...(body.userApprovelResponce !== undefined && { userApprovelResponce: body.userApprovelResponce }),
      ...(body.userInputRequred !== undefined && { userInputRequred: body.userInputRequred }),
      ...(body.userComment !== undefined && { userComment: body.userComment }),
    };

    const currentProcess = getResult.Item.process || [];
    const updatedProcess = [...currentProcess, newProcess];

    const result = await docClient.send(new UpdateCommand({
      TableName: WORK_REQUESTS_TABLE!,
      Key: { requestId },
      UpdateExpression: 'SET #process = :process, updatedAt = :updatedAt',
      ExpressionAttributeNames: {
        '#process': 'process',
      },
      ExpressionAttributeValues: {
        ':process': updatedProcess,
        ':updatedAt': timestamp,
      },
      ReturnValues: 'ALL_NEW',
    }));

    res.status(200).json({
      message: 'Process added successfully',
      process: newProcess,
      workRequest: result.Attributes,
    });
  } catch (error) {
    console.error('Error adding process:', error);
    res.status(500).json({ error: 'Failed to add process' });
  }
};

export const updateProcess = async (req: Request, res: Response): Promise<void> => {
  try {
    const { requestId, processId } = req.params;
    const body: AddProcessBody = req.body;

    if (!requestId || !processId) {
      res.status(400).json({ error: 'requestId and processId are required' });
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

    const currentProcess = getResult.Item.process || [];
    const processIndex = currentProcess.findIndex((p: Process) => p.processId === processId);

    if (processIndex === -1) {
      res.status(404).json({ error: 'Process not found' });
      return;
    }

    const timestamp = new Date().toISOString();
    const updatedProcessItem: Process = {
      ...currentProcess[processIndex],
      ...(body.name && { name: body.name }),
      ...(body.isCompleted !== undefined && { isCompleted: body.isCompleted }),
      ...(body.attachments !== undefined && { attachments: body.attachments }),
      ...(body.url && { url: body.url }),
      ...(body.approvelRequired !== undefined && { approvelRequired: body.approvelRequired }),
      ...(body.userApprovelResponce !== undefined && { userApprovelResponce: body.userApprovelResponce }),
      ...(body.userInputRequred !== undefined && { userInputRequred: body.userInputRequred }),
      ...(body.userComment !== undefined && { userComment: body.userComment }),
      lastUpdatedDate: timestamp,
    };

    currentProcess[processIndex] = updatedProcessItem;

    const result = await docClient.send(new UpdateCommand({
      TableName: WORK_REQUESTS_TABLE!,
      Key: { requestId },
      UpdateExpression: 'SET #process = :process, updatedAt = :updatedAt',
      ExpressionAttributeNames: {
        '#process': 'process',
      },
      ExpressionAttributeValues: {
        ':process': currentProcess,
        ':updatedAt': timestamp,
      },
      ReturnValues: 'ALL_NEW',
    }));

    res.status(200).json({
      message: 'Process updated successfully',
      process: updatedProcessItem,
      workRequest: result.Attributes,
    });
  } catch (error) {
    console.error('Error updating process:', error);
    res.status(500).json({ error: 'Failed to update process' });
  }
};

export const removeProcess = async (req: Request, res: Response): Promise<void> => {
  try {
    const { requestId, processId } = req.params;

    if (!requestId || !processId) {
      res.status(400).json({ error: 'requestId and processId are required' });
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

    const currentProcess = getResult.Item.process || [];
    const updatedProcess = currentProcess.filter((p: Process) => p.processId !== processId);

    if (currentProcess.length === updatedProcess.length) {
      res.status(404).json({ error: 'Process not found' });
      return;
    }

    const timestamp = new Date().toISOString();

    const result = await docClient.send(new UpdateCommand({
      TableName: WORK_REQUESTS_TABLE!,
      Key: { requestId },
      UpdateExpression: 'SET #process = :process, updatedAt = :updatedAt',
      ExpressionAttributeNames: {
        '#process': 'process',
      },
      ExpressionAttributeValues: {
        ':process': updatedProcess,
        ':updatedAt': timestamp,
      },
      ReturnValues: 'ALL_NEW',
    }));

    res.status(200).json({
      message: 'Process removed successfully',
      processId,
      workRequest: result.Attributes,
    });
  } catch (error) {
    console.error('Error removing process:', error);
    res.status(500).json({ error: 'Failed to remove process' });
  }
};

export const approveProcess = async (req: Request, res: Response): Promise<void> => {
  try {
    const { requestId, processId } = req.params;
    const body = req.body;

    if (!requestId || !processId) {
      res.status(400).json({ error: 'requestId and processId are required' });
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

    const currentProcess = getResult.Item.process || [];
    const processIndex = currentProcess.findIndex((p: Process) => p.processId === processId);

    if (processIndex === -1) {
      res.status(404).json({ error: 'Process not found' });
      return;
    }

    const timestamp = new Date().toISOString();
    const updatedProcessItem: Process = {
      ...currentProcess[processIndex],
      ...(body.userApprovelResponce !== undefined && { userApprovelResponce: body.userApprovelResponce }),
      ...(body.userComment !== undefined && { userComment: body.userComment }),
      lastUpdatedDate: timestamp,
    };

    currentProcess[processIndex] = updatedProcessItem;

    const result = await docClient.send(new UpdateCommand({
      TableName: WORK_REQUESTS_TABLE!,
      Key: { requestId },
      UpdateExpression: 'SET #process = :process, updatedAt = :updatedAt',
      ExpressionAttributeNames: {
        '#process': 'process',
      },
      ExpressionAttributeValues: {
        ':process': currentProcess,
        ':updatedAt': timestamp,
      },
      ReturnValues: 'ALL_NEW',
    }));

    res.status(200).json({
      message: 'Process approval updated successfully',
      process: updatedProcessItem,
      workRequest: result.Attributes,
    });
  } catch (error) {
    console.error('Error approving process:', error);
    res.status(500).json({ error: 'Failed to approve process' });
  }
};
