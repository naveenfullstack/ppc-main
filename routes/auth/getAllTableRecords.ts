import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, ScanCommand } from '@aws-sdk/lib-dynamodb';

const client = new DynamoDBClient({ region: process.env.REGION || 'us-east-1' });
const docClient = DynamoDBDocumentClient.from(client);

export const getAllTableRecords = async (req: Request, res: Response): Promise<void> => {
    try {
        const { tableName } = req.body;

        // Validate input
        if (!tableName || typeof tableName !== 'string') {
            res.status(400).json({ 
                error: 'Invalid request. tableName is required and must be a string.' 
            });
            return;
        }

        // Trim and validate table name
        const sanitizedTableName = tableName.trim();
        if (sanitizedTableName.length === 0) {
            res.status(400).json({ 
                error: 'Table name cannot be empty.' 
            });
            return;
        }

        // Scan the DynamoDB table
        const params = {
            TableName: sanitizedTableName,
        };

        const result = await docClient.send(new ScanCommand(params));

        // Return all records as-is
        res.status(200).json({
            success: true,
            tableName: sanitizedTableName,
            itemCount: result.Items?.length || 0,
            items: result.Items || [],
            scannedCount: result.ScannedCount,
        });

    } catch (error: any) {
        console.error('Error fetching table records:', error);

        // Handle specific DynamoDB errors
        if (error.name === 'ResourceNotFoundException') {
            res.status(404).json({ 
                error: `DynamoDB table not found: ${error.message}` 
            });
            return;
        }

        if (error.name === 'AccessDeniedException') {
            res.status(403).json({ 
                error: `Access denied to DynamoDB table: ${error.message}` 
            });
            return;
        }

        if (error.name === 'ValidationException') {
            res.status(400).json({ 
                error: `Invalid table name or request: ${error.message}` 
            });
            return;
        }

        // Generic error response
        res.status(500).json({ 
            error: 'Failed to retrieve table records',
            details: error.message || 'Unknown error occurred'
        });
    }
};
