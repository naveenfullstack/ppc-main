import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import axios from 'axios';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);

interface DomainStatusBody {
    workspaceId: string;
}

export const getDomainStatus = async (req: Request, res: Response): Promise<void> => {
    try {
        const { workspaceId }: DomainStatusBody = req.body;

        // Validate required fields
        if (!workspaceId) {
            res.status(400).json({
                error: 'workspaceId is required',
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

        // Validate zoneId exists in domain table
        const domainResult = await docClient.send(new QueryCommand({
            TableName: process.env.DOMAINS_TABLE!,
            IndexName: 'WorkspaceIdIndex',
            KeyConditionExpression: 'workspaceId = :workspaceId',
            ExpressionAttributeValues: {
                ':workspaceId': workspaceId,
            },
        }));

        if (!domainResult.Items || domainResult.Items.length === 0) {
            res.status(200).json({
                workspaceId,
                count: 0,
                domains: [],
            });
            return;
        }

        const domains = domainResult.Items;
        const processedDomains = [];

        // Process each domain
        for (const domain of domains) {
            const domainActive = domain.active === true;

            // If domain is already active, add to results without calling Cloudflare
            if (domainActive) {
                processedDomains.push({
                    domainId: domain.domainId,
                    domainName: domain.domainName,
                    zoneId: domain.zoneId,
                    pepcutDomain: domain.pepcutDomain || false,
                    workspaceId: domain.workspaceId,
                    active: true,
                    createdAt: domain.createdAt,
                    updatedAt: domain.updatedAt,
                });
                continue;
            }

            // Check status with Cloudflare only if domain is not active
            try {
                const cloudflareResponse = await axios.get(
                    `${process.env.CLOUDFLARE_API_URL || 'https://api.cloudflare.com/client/v4'}/zones/${domain.zoneId}`,
                    {
                        headers: {
                            'Authorization': `Bearer ${process.env.CLOUDFLARE_BEARER_TOKEN}`,
                            'Content-Type': 'application/json',
                        },
                    }
                );

                const cloudflareData = cloudflareResponse.data;
                const cloudflareActive = cloudflareData.result?.status === 'active';

                if (cloudflareActive) {
                    // Update domain status in DynamoDB
                    const updatedAt = new Date().toISOString();
                    await docClient.send(new UpdateCommand({
                        TableName: process.env.DOMAINS_TABLE!,
                        Key: { domainId: domain.domainId },
                        UpdateExpression: 'SET active = :active, updatedAt = :updatedAt',
                        ExpressionAttributeValues: {
                            ':active': true,
                            ':updatedAt': updatedAt,
                        },
                    }));

                    // Add updated domain details
                    processedDomains.push({
                        domainId: domain.domainId,
                        domainName: domain.domainName,
                        zoneId: domain.zoneId,
                        pepcutDomain: domain.pepcutDomain || false,
                        workspaceId: domain.workspaceId,
                        active: true,
                        createdAt: domain.createdAt,
                        updatedAt: updatedAt,
                    });
                } else {
                    // Domain is not active in Cloudflare, include Cloudflare response
                    processedDomains.push({
                        domainId: domain.domainId,
                        domainName: domain.domainName,
                        zoneId: domain.zoneId,
                        pepcutDomain: domain.pepcutDomain || false,
                        workspaceId: domain.workspaceId,
                        active: false,
                        createdAt: domain.createdAt,
                        updatedAt: domain.updatedAt,
                        cloudflareResponse: cloudflareData,
                    });
                }
            } catch (cfError) {
                // If Cloudflare call fails for this domain, include error info
                processedDomains.push({
                    domainId: domain.domainId,
                    domainName: domain.domainName,
                    zoneId: domain.zoneId,
                    pepcutDomain: domain.pepcutDomain || false,
                    workspaceId: domain.workspaceId,
                    active: false,
                    createdAt: domain.createdAt,
                    updatedAt: domain.updatedAt,
                    error: axios.isAxiosError(cfError)
                        ? cfError.response?.data || cfError.message
                        : 'Failed to check domain status',
                });
            }
        }

        // Return all processed domains
        res.status(200).json({
            workspaceId,
            count: processedDomains.length,
            domains: processedDomains,
        });
    } catch (error) {
        console.error('Error checking domain status:', error);

        // Handle axios errors specifically
        if (axios.isAxiosError(error)) {
            const status = error.response?.status || 500;
            const errorData = error.response?.data;

            res.status(status).json({
                error: 'Failed to check domain status with Cloudflare',
                details: errorData || error.message,
            });
            return;
        }

        res.status(500).json({
            error: 'Failed to check domain status',
            details: error instanceof Error ? error.message : 'Unknown error',
        });
    }
};
