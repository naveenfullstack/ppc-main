import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand, GetCommand } from '@aws-sdk/lib-dynamodb';
import { randomUUID } from 'crypto';
import axios from 'axios';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);

interface AddDomainBody {
    domainName: string;
    workspaceId: string;
}

interface DomainRecord {
    domainId: string;
    domainName: string;
    zoneId: string;
    pepcutDomain: boolean;
    active: boolean;
    workspaceId: string;
    createdAt: string;
    updatedAt: string;
}

interface CloudflareZoneResponse {
    success: boolean;
    errors: Array<{
        code: number;
        message: string;
    }>;
    messages: string[];
    result: {
        id: string;
        name: string;
        status: string;
        [key: string]: any;
    } | null;
}

export const addDomain = async (req: Request, res: Response): Promise<void> => {
    try {
        const { domainName, workspaceId }: AddDomainBody = req.body;

        // Validate required fields
        if (!domainName || !workspaceId) {
            res.status(400).json({
                error: 'domainName and workspaceId are required',
            });
            return;
        }

        // Validate environment variables
        if (!process.env.CLOUDFLARE_ACCOUNT_ID || !process.env.CLOUDFLARE_BEARER_TOKEN) {
            res.status(500).json({
                error: 'Cloudflare configuration is missing',
            });
            return;
        }

        // Validate workspace exists
        const workspaceResult = await docClient.send(new GetCommand({
            TableName: process.env.WORKSPACE_TABLE!,
            Key: { workspaceId },
        }));

        if (!workspaceResult.Item) {
            res.status(404).json({
                error: 'Workspace not found',
            });
            return;
        }

        // Create zone in Cloudflare
        const cloudflareResponse = await axios.post<CloudflareZoneResponse>(
            `${process.env.CLOUDFLARE_API_URL || 'https://api.cloudflare.com/client/v4'}/zones`,
            {
                name: domainName,
                account: {
                    id: process.env.CLOUDFLARE_ACCOUNT_ID,
                },
                jump_start: true
            },
            {
                headers: {
                    'Authorization': `Bearer ${process.env.CLOUDFLARE_BEARER_TOKEN}`,
                    'Content-Type': 'application/json',
                },
            }
        );

        const cloudflareData = cloudflareResponse.data;

        // Handle Cloudflare errors
        if (!cloudflareData.success || !cloudflareData.result) {
            res.status(400).json({
                success: false,
                errors: cloudflareData.errors,
                messages: cloudflareData.messages,
                result: null,
            });
            return;
        }

        // Save domain record to DynamoDB
        const domainId = randomUUID();
        const timestamp = new Date().toISOString();

        const domainRecord: DomainRecord = {
            domainId,
            domainName,
            zoneId: cloudflareData.result.id,
            pepcutDomain: false,
            workspaceId,
            active: false,
            createdAt: timestamp,
            updatedAt: timestamp,
        };

        await docClient.send(new PutCommand({
            TableName: process.env.DOMAINS_TABLE!,
            Item: domainRecord,
            ConditionExpression: 'attribute_not_exists(domainId)',
        }));

        // Return success response with domain record and Cloudflare response
        res.status(201).json({
            domainName: domainRecord.domainName,
            zoneId: domainRecord.zoneId,
            pepcutDomain: domainRecord.pepcutDomain,
            workspaceId: domainRecord.workspaceId,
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
                error: 'Failed to add domain to Cloudflare',
                details: error.message,
            });
            return;
        }

        res.status(500).json({
            error: 'Failed to add domain',
            details: error instanceof Error ? error.message : 'Unknown error',
        });
    }
};
