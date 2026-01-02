import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { randomUUID } from 'crypto';
import { WorkRequest, CreateWorkRequestBody, Process } from '../../../shared/types/workRequestTypes';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const WORK_REQUESTS_TABLE = process.env.WORK_REQUESTS_TABLE;
const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE;

export const addRequest = async (req: Request, res: Response): Promise<void> => {
  try {
    const body: CreateWorkRequestBody = req.body;

    // Validate required fields
    if (!body.projectName || !body.type || !body.workspaceId) {
      res.status(400).json({
        error: 'projectName, type, and workspaceId are required',
      });
      return;
    }

    if (!body.requirement || !Array.isArray(body.requirement.expectedFunctionalities)) {
      res.status(400).json({
        error: 'requirement with expectedFunctionalities array is required',
      });
      return;
    }

    // Validate workspace exists
    const workspaceResult = await docClient.send(new GetCommand({
      TableName: WORKSPACE_TABLE!,
      Key: { workspaceId: body.workspaceId },
    }));

    if (!workspaceResult.Item) {
      res.status(404).json({
        error: 'Workspace not found',
      });
      return;
    }

    const requestId = randomUUID();
    const timestamp = new Date().toISOString();

    // Process the process array if provided
    const processArray: Process[] = body.process ? body.process.map((proc) => ({
      processId: randomUUID(),
      name: proc.name,
      domain: proc.domain,
      createdDate: proc.createdDate || timestamp,
      lastUpdatedDate: proc.lastUpdatedDate || timestamp,
      isCompleted: proc.isCompleted || true,
      attachments: proc.attachments || [],
      approvel: false,
      approvelReqed: false,
    })) : [];

    const workRequest: WorkRequest = {
      requestId,
      projectName: body.projectName,
      type: body.type,
      description: body.description,
      workspaceId: body.workspaceId,
      isCompleted: false,
      expectedDeliveryDate: body.expectedDeliveryDate,
      budget: body.budget,
      noBudget: body.noBudget || false,
      requirement: {
        notes: body.requirement.notes,
        attachments: body.requirement.attachments || [],
        designURL: body.requirement.designURL,
        priority: body.requirement.priority,
        expectedFunctionalities: body.requirement.expectedFunctionalities,
      },
      process: processArray,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    await docClient.send(new PutCommand({
      TableName: WORK_REQUESTS_TABLE!,
      Item: workRequest,
      ConditionExpression: 'attribute_not_exists(requestId)',
    }));

    // Update workspace with new request ID
    await docClient.send(new UpdateCommand({
      TableName: WORKSPACE_TABLE!,
      Key: { workspaceId: body.workspaceId },
      UpdateExpression: 'SET requests = list_append(if_not_exists(requests, :emptyList), :newRequest)',
      ExpressionAttributeValues: {
        ':newRequest': [requestId],
        ':emptyList': [],
      },
    }));

    res.status(201).json({
      message: 'Work request created successfully',
      workRequest
    });
  } catch (error) {
    console.error('Error creating work request:', error);
    res.status(500).json({ error: 'Failed to create work request' });
  }
};
