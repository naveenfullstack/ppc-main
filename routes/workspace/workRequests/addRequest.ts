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
    if (!body.projectName || !body.type || !body.workspaceId || !body.projectId) {
      res.status(400).json({
        error: 'projectName, type, workspaceId, and projectId are required',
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

    // Validate projectId exists in workspace websites
    const workspace = workspaceResult.Item;
    const websites = workspace.websites || [];
    const projectExists = websites.some((website: any) => website.id === body.projectId);

    if (!projectExists) {
      res.status(404).json({
        error: 'Project not found in workspace',
        message: 'The provided projectId does not exist in this workspace',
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
      isCompleted: proc.isCompleted || false,
      attachments: proc.attachments || [],
      approval: false,
      approvalReq: false,
    })) : [];

    const workRequest: WorkRequest = {
      requestId,
      projectName: body.projectName,
      type: body.type,
      description: body.description,
      workspaceId: body.workspaceId,
      projectId: body.projectId,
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
