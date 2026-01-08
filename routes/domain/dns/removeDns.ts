import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, QueryCommand } from '@aws-sdk/lib-dynamodb';
import axios from 'axios';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);

interface CloudflareDnsDeleteResponse {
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

export const removeDnsRecord = async (req: Request, res: Response): Promise<void> => {
    try {
        const { workspaceId, zoneId, dnsRecordId } = req.params;

        // Validate required fields
        if (!dnsRecordId) {
            res.status(400).json({
                error: 'dnsRecordId is required',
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

        // Verify the zone exists in the database and belongs to the workspace
        const domainQueryResult = await docClient.send(new QueryCommand({
            TableName: process.env.DOMAINS_TABLE!,
            IndexName: 'ZoneIdIndex',
            KeyConditionExpression: 'zoneId = :zoneId',
            ExpressionAttributeValues: {
                ':zoneId': zoneId,
            },
        }));

        if (!domainQueryResult.Items || domainQueryResult.Items.length === 0) {
            res.status(404).json({
                error: 'Zone not found in database',
            });
            return;
        }

        const domainResult = domainQueryResult.Items[0];

        if (domainResult.workspaceId !== workspaceId) {
            res.status(403).json({
                error: 'Zone does not belong to this workspace',
            });
            return;
        }

        // Delete DNS record from Cloudflare
        const cloudflareResponse = await axios.delete<CloudflareDnsDeleteResponse>(
            `${process.env.CLOUDFLARE_API_URL || 'https://api.cloudflare.com/client/v4'}/zones/${zoneId}/dns_records/${dnsRecordId}`,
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

        // Return success response
        res.status(200).json({
            success: true,
            message: 'DNS record deleted successfully from Cloudflare',
            result: cloudflareData.result,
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
                error: 'Failed to remove DNS record from Cloudflare',
                details: error.message,
            });
            return;
        }

        res.status(500).json({
            error: 'Failed to remove DNS record',
            details: error instanceof Error ? error.message : 'Unknown error',
        });
    }
};