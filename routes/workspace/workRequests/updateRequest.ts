import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { UpdateWorkRequestBody } from '../../../shared/types/workRequestTypes';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);
const WORK_REQUESTS_TABLE = process.env.WORK_REQUESTS_TABLE;

export const updateRequest = async (req: Request, res: Response): Promise<void> => {
  try {
    const { requestId } = req.params;
    const body: UpdateWorkRequestBody = req.body;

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

    const timestamp = new Date().toISOString();
    const updateExpressions: string[] = ['updatedAt = :updatedAt'];
    const expressionAttributeValues: any = {
      ':updatedAt': timestamp,
    };

    if (body.projectName !== undefined) {
      updateExpressions.push('projectName = :projectName');
      expressionAttributeValues[':projectName'] = body.projectName;
    }

    if (body.type !== undefined) {
      updateExpressions.push('#type = :type');
      expressionAttributeValues[':type'] = body.type;
    }

    if (body.description !== undefined) {
      updateExpressions.push('description = :description');
      expressionAttributeValues[':description'] = body.description;
    }

    if (body.isCompleted !== undefined) {
      updateExpressions.push('isCompleted = :isCompleted');
      expressionAttributeValues[':isCompleted'] = body.isCompleted;
    }

    if (body.amount !== undefined) {
      updateExpressions.push('amount = :amount');
      expressionAttributeValues[':amount'] = body.amount;
    }

    if (body.noBudget !== undefined) {
      updateExpressions.push('noBudget = :noBudget');
      expressionAttributeValues[':noBudget'] = body.noBudget;
    }

    if (body.paymentInfo !== undefined && body.paymentInfo.length > 0) {
      updateExpressions.push('paymentInfo = list_append(if_not_exists(paymentInfo, :emptyList), :paymentInfo)');
      expressionAttributeValues[':paymentInfo'] = body.paymentInfo;
      expressionAttributeValues[':emptyList'] = [];
    }

    if (body.requirement !== undefined) {
      updateExpressions.push('requirement = :requirement');
      expressionAttributeValues[':requirement'] = body.requirement;
    }

    const result = await docClient.send(new UpdateCommand({
      TableName: WORK_REQUESTS_TABLE!,
      Key: { requestId },
      UpdateExpression: 'SET ' + updateExpressions.join(', '),
      ExpressionAttributeNames: body.type !== undefined ? { '#type': 'type' } : undefined,
      ExpressionAttributeValues: expressionAttributeValues,
      ReturnValues: 'ALL_NEW',
    }));

    res.status(200).json({
      message: 'Work request updated successfully',
      workRequest: result.Attributes,
    });
  } catch (error) {
    console.error('Error updating work request:', error);
    res.status(500).json({ error: 'Failed to update work request' });
  }
};
