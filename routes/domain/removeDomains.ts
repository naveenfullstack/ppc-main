import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, DeleteCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import axios from 'axios';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);

interface CloudflareDeleteResponse {
    success: boolean;
    errors: Array<{
        code: number;
        message: string;
    }>;
    messages: string[];
    result: {
        id: string;
    } | null;
}

export const removeDomain = async (req: Request, res: Response): Promise<void> => {
    try {
        const { zoneId, workspaceId } = req.params; //workspaceId used by middleware

        // Validate required fields
        if (!zoneId) {
            res.status(400).json({
                error: 'zoneId is required',
            });
            return;
        }

        // Validate environment variables
        if (!process.env.CLOUDFLARE_BEARER_TOKEN) {
            res.status(500).json({
                error: 'Cloudflare configuration is missing',
            });
            return;
        }

        // Delete zone from Cloudflare
        const cloudflareResponse = await axios.delete<CloudflareDeleteResponse>(
            `${process.env.CLOUDFLARE_API_URL || 'https://api.cloudflare.com/client/v4'}/zones/${zoneId}`,
            {
                headers: {
                    'Authorization': `Bearer ${process.env.CLOUDFLARE_BEARER_TOKEN}`,
                    'Content-Type': 'application/json',
                },
            }
        );

        const cloudflareData = cloudflareResponse.data;

        // Handle Cloudflare errors
        if (!cloudflareData.success) {
            res.status(400).json({
                success: false,
                errors: cloudflareData.errors,
                messages: cloudflareData.messages,
                result: null,
            });
            return;
        }

        // Find domain in DynamoDB by zoneId
        const queryResult = await docClient.send(new QueryCommand({
            TableName: process.env.DOMAINS_TABLE!,
            IndexName: 'ZoneIdIndex',
            KeyConditionExpression: 'zoneId = :zoneId',
            ExpressionAttributeValues: {
                ':zoneId': zoneId,
            },
        }));

        // If domain not found in DB, still return success since Cloudflare deletion succeeded
        if (!queryResult.Items || queryResult.Items.length === 0) {
            res.status(200).json({
                message: 'Domain deleted from Cloudflare successfully, but not found in database',
                cloudflareResponse: cloudflareData,
            });
            return;
        }

        const domain = queryResult.Items[0];

        // Delete domain from DynamoDB
        await docClient.send(new DeleteCommand({
            TableName: process.env.DOMAINS_TABLE!,
            Key: { domainId: domain.domainId },
        }));

        // Return success response
        res.status(200).json({
            message: 'Domain deleted successfully from Cloudflare and database',
            domainId: domain.domainId,
            zoneId: zoneId,
            cloudflareResponse: cloudflareData,
        });
    } catch (error) {
        // Handle axios errors specifically
        if (axios.isAxiosError(error)) {
            const status = error.response?.status || 500;
            const errorData = error.response?.data;

            // If Cloudflare returned error details, return them
            if (errorData && errorData.errors) {
                res.status(status).json({
                    success: false,
                    error: 'Cloudflare API error',
                    errors: errorData.errors,
                    messages: errorData.messages || [],
                });
                return;
            }

            res.status(status).json({
                error: 'Failed to remove domain from Cloudflare',
                details: error.message,
            });
            return;
        }

        res.status(500).json({
            error: 'Failed to remove domain',
            details: error instanceof Error ? error.message : 'Unknown error',
        });
    }
};
