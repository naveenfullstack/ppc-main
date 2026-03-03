import { Request, Response } from "express";
import {
    AmplifyClient,
    GetJobCommand,
    ListJobsCommand
} from "@aws-sdk/client-amplify";
import { S3Client, HeadObjectCommand } from "@aws-sdk/client-s3";
import { LambdaClient, InvokeCommand } from "@aws-sdk/client-lambda";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { v4 as uuidv4 } from "uuid";

const amplifyClient = new AmplifyClient({ region: process.env.REGION || "us-east-1" });
const s3Client = new S3Client({ region: process.env.REGION || "us-east-1" });
const lambdaClient = new LambdaClient({ region: process.env.REGION || "us-east-1" });
const dynamoClient = new DynamoDBClient({ region: process.env.REGION || "us-east-1" });
const dynamoDbClient = DynamoDBDocumentClient.from(dynamoClient);

export interface CreateAmplifyAppInput {
    appName: string;
    branchName: string;
    workspaceId: string;
    websiteId: string;
    s3Url: string;
    isPrivate?: boolean;
}

export interface RedeployAmplifyAppInput {
    appId: string;
    branchName: string;
    workspaceId: string;
    s3Url: string;
    isPrivate?: boolean;
}

export const createAmplifyApp = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId; // Set by auth middleware

        if (!userId) {
            return res.status(401).json({ error: "Unauthorized - userId not found" });
        }

        const { appName, branchName, workspaceId, websiteId, s3Url, isPrivate }: CreateAmplifyAppInput = req.body;

        // Validate required fields
        if (!appName || !branchName || !workspaceId || !websiteId || !s3Url) {
            return res.status(400).json({
                error: "Missing required fields. Please provide appName, branchName, workspaceId, websiteId, and s3Url"
            });
        }

        // Parse S3 URL to extract bucket and key
        let bucketName: string;
        let s3Key: string;
        try {
            const s3UrlPattern = /^s3:\/\/([^\/]+)\/(.+)$/;
            const match = s3Url.match(s3UrlPattern);
            if (!match) {
                return res.status(400).json({
                    error: "Invalid s3Url format. Expected format: s3://bucket-name/key"
                });
            }
            bucketName = match[1];
            s3Key = match[2];
        } catch (error) {
            return res.status(400).json({
                error: "Failed to parse s3Url",
                details: (error as Error).message
            });
        }

        // Validate bucket matches expected bucket based on isPrivate
        const expectedBucket = isPrivate === true
            ? process.env.CLIENT_MEDIA_PRIVATE_BUCKET
            : process.env.CLIENT_MEDIA_BUCKET;

        if (bucketName !== expectedBucket) {
            return res.status(400).json({
                error: `Invalid bucket. Expected ${isPrivate ? 'private' : 'public'} bucket: ${expectedBucket}`
            });
        }

        // Validate s3Key is in correct workspace folder
        if (!s3Key.startsWith(`${workspaceId}/`)) {
            return res.status(400).json({
                error: "Invalid s3Key. File must be in workspace folder."
            });
        }

        // Validate workspace exists before uploading
        const workspaceResult = await dynamoDbClient.send(new GetCommand({
            TableName: process.env.WORKSPACE_TABLE || '',
            Key: { workspaceId: workspaceId }
        }));

        if (!workspaceResult.Item) {
            return res.status(404).json({
                error: "Workspace not found. Please verify workspaceId."
            });
        }

        // Validate website exists in workspace
        const websites = workspaceResult.Item.websites || [];
        const websiteExists = websites.some((w: any) => w.id === websiteId);

        if (!websiteExists) {
            return res.status(404).json({
                error: "Website not found in workspace. Please verify websiteId."
            });
        }

        // Verify file exists in S3
        let fileSize = 0;
        const fileName = s3Key.split('/').pop() || 'deployment.zip';
        try {
            const headCommand = new HeadObjectCommand({
                Bucket: bucketName,
                Key: s3Key
            });
            const headResponse = await s3Client.send(headCommand);
            fileSize = headResponse.ContentLength || 0;
            console.log(`Verified S3 file exists: ${s3Url}, size: ${fileSize} bytes`);
        } catch (error: any) {
            if (error.name === 'NotFound') {
                return res.status(404).json({
                    error: "File not found in S3. Please upload the file first."
                });
            }
            console.error('Error verifying S3 file:', error);
            return res.status(500).json({
                error: "Failed to verify S3 file",
                details: error.message
            });
        }

        const assetId = uuidv4();
        const timestamp = new Date().toISOString();
        const httpsS3Url = `https://${bucketName}.s3.amazonaws.com/${s3Key}`;

        console.log(`Using S3 file: ${s3Url}`);

        // Get subscriptionId from previously validated workspace
        const subscriptionId = workspaceResult.Item.subscriptionId;

        if (!subscriptionId) {
            console.error(`No subscriptionId found for workspace: ${workspaceId}`);
        }

        // Add to media/assets table
        const mediaItem = {
            fileId: assetId,
            assetId,
            subscriptionId,
            workspaceId,
            s3Url: httpsS3Url,
            s3Key,
            size: fileSize,
            filetype: 'application/zip',
            fileName,
            createdAt: timestamp,
            private: isPrivate === true,
            metadata: {
                appName,
                branchName,
                websiteId,
                type: 'deployment'
            }
        };

        await dynamoDbClient.send(new PutCommand({
            TableName: process.env.ASSETS_TABLE || '',
            Item: mediaItem
        }));

        console.log(`Added deployment asset to table: ${assetId}`);

        // Update subscription storage usage if subscriptionId exists
        if (subscriptionId) {
            const subscriptionResult = await dynamoDbClient.send(new GetCommand({
                TableName: process.env.SUBSCRIPTIONS_TABLE || '',
                Key: { fileId: subscriptionId }
            }));

            if (subscriptionResult.Item) {
                const currentStorage = subscriptionResult.Item.workspaceBilling?.usage?.storage || 0;
                const newStorage = currentStorage + fileSize;

                await dynamoDbClient.send(new UpdateCommand({
                    TableName: process.env.SUBSCRIPTIONS_TABLE || '',
                    Key: { fileId: subscriptionId },
                    UpdateExpression: "SET workspaceBilling.#usage.#storage = :storage, updatedAt = :updatedAt",
                    ExpressionAttributeNames: {
                        "#usage": "usage",
                        "#storage": "storage"
                    },
                    ExpressionAttributeValues: {
                        ":storage": newStorage,
                        ":updatedAt": timestamp
                    }
                }));

                console.log(`Updated subscription storage usage: ${newStorage}`);
            }
        }

        // Invoke Lambda synchronously to handle deployment and get appId
        const deploymentEvent = {
            type: 'create',
            userId: userId,
            s3Url: s3Url,
            appName: appName,
            branchName: branchName,
            workspaceId: workspaceId,
            websiteId: websiteId
        };

        const invokeCommand = new InvokeCommand({
            FunctionName: `ppc-main-${process.env.STAGE || 'dev'}-deploymentHandler`,
            InvocationType: 'RequestResponse', // Synchronous invocation to get appId
            Payload: JSON.stringify(deploymentEvent)
        });

        const lambdaResponse = await lambdaClient.send(invokeCommand);
        
        // Parse Lambda response
        let deploymentResult: any = {};
        if (lambdaResponse.Payload) {
            const payloadString = new TextDecoder().decode(lambdaResponse.Payload);
            deploymentResult = JSON.parse(payloadString);
        }

        console.log(`Deployment Lambda completed for app: ${deploymentResult.appId || appName}`);

        // Return success response with appId
        return res.status(202).json({
            message: "Deployment initiated successfully. Use the status endpoint to check progress.",
            data: {
                appId: deploymentResult.appId,
                appName: deploymentResult.appName || appName,
                defaultDomain: deploymentResult.defaultDomain,
                branchName: branchName,
                workspaceId: workspaceId,
                websiteId: websiteId,
                s3Url: s3Url,
                jobId: deploymentResult.jobId,
                status: deploymentResult.status || "PENDING",
                note: "Deployment is being processed. Check status using GET /deployment/status/:appId/:branchName"
            }
        });

    } catch (error: any) {
        console.error("Error creating Amplify app:", error);

        // Handle specific AWS errors
        if (error.name === "LimitExceededException") {
            return res.status(429).json({
                error: "Rate limit exceeded. Please try again later.",
                details: error.message
            });
        }

        if (error.name === "BadRequestException") {
            return res.status(400).json({
                error: "Invalid request parameters",
                details: error.message
            });
        }

        return res.status(500).json({
            error: "Failed to create Amplify app",
            details: error.message
        });
    }
};

export const redeployAmplifyApp = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId; // Set by auth middleware

        if (!userId) {
            return res.status(401).json({ error: "Unauthorized - userId not found" });
        }

        const { appId, branchName, workspaceId, s3Url, isPrivate }: RedeployAmplifyAppInput = req.body;

        // Validate required fields
        if (!appId || !branchName || !workspaceId || !s3Url) {
            return res.status(400).json({
                error: "Missing required fields. Please provide appId, branchName, workspaceId, and s3Url"
            });
        }

        // Parse S3 URL to extract bucket and key
        let bucketName: string;
        let s3Key: string;
        try {
            const s3UrlPattern = /^s3:\/\/([^\/]+)\/(.+)$/;
            const match = s3Url.match(s3UrlPattern);
            if (!match) {
                return res.status(400).json({
                    error: "Invalid s3Url format. Expected format: s3://bucket-name/key"
                });
            }
            bucketName = match[1];
            s3Key = match[2];
        } catch (error) {
            return res.status(400).json({
                error: "Failed to parse s3Url",
                details: (error as Error).message
            });
        }

        // Validate bucket matches expected bucket based on isPrivate
        const expectedBucket = isPrivate === true
            ? process.env.CLIENT_MEDIA_PRIVATE_BUCKET
            : process.env.CLIENT_MEDIA_BUCKET;

        if (bucketName !== expectedBucket) {
            return res.status(400).json({
                error: `Invalid bucket. Expected ${isPrivate ? 'private' : 'public'} bucket: ${expectedBucket}`
            });
        }

        // Validate s3Key is in correct workspace folder
        if (!s3Key.startsWith(`${workspaceId}/`)) {
            return res.status(400).json({
                error: "Invalid s3Key. File must be in workspace folder."
            });
        }

        // Validate workspace exists before uploading
        const workspaceResult = await dynamoDbClient.send(new GetCommand({
            TableName: process.env.WORKSPACE_TABLE || '',
            Key: { workspaceId: workspaceId }
        }));

        if (!workspaceResult.Item) {
            return res.status(404).json({
                error: "Workspace not found. Please verify workspaceId."
            });
        }

        // Verify file exists in S3
        let fileSize = 0;
        const fileName = s3Key.split('/').pop() || 'deployment.zip';
        try {
            const headCommand = new HeadObjectCommand({
                Bucket: bucketName,
                Key: s3Key
            });
            const headResponse = await s3Client.send(headCommand);
            fileSize = headResponse.ContentLength || 0;
            console.log(`Verified S3 file exists: ${s3Url}, size: ${fileSize} bytes`);
        } catch (error: any) {
            if (error.name === 'NotFound') {
                return res.status(404).json({
                    error: "File not found in S3. Please upload the file first."
                });
            }
            console.error('Error verifying S3 file:', error);
            return res.status(500).json({
                error: "Failed to verify S3 file",
                details: error.message
            });
        }

        const assetId = uuidv4();
        const timestamp = new Date().toISOString();
        const httpsS3Url = `https://${bucketName}.s3.amazonaws.com/${s3Key}`;

        console.log(`Using S3 file: ${s3Url}`);

        // Get subscriptionId from previously validated workspace
        const subscriptionId = workspaceResult.Item.subscriptionId;

        if (!subscriptionId) {
            console.error(`No subscriptionId found for workspace: ${workspaceId}`);
        }

        // Add to media/assets table
        const mediaItem = {
            fileId: assetId,
            assetId,
            subscriptionId,
            workspaceId,
            s3Url: httpsS3Url,
            s3Key,
            size: fileSize,
            filetype: 'application/zip',
            fileName,
            createdAt: timestamp,
            private: isPrivate === true,
            metadata: {
                appId,
                branchName,
                type: 'deployment-redeploy'
            }
        };

        await dynamoDbClient.send(new PutCommand({
            TableName: process.env.ASSETS_TABLE || '',
            Item: mediaItem
        }));

        console.log(`Added redeployment asset to table: ${assetId}`);

        // Update subscription storage usage if subscriptionId exists
        if (subscriptionId) {
            const subscriptionResult = await dynamoDbClient.send(new GetCommand({
                TableName: process.env.SUBSCRIPTIONS_TABLE || '',
                Key: { fileId: subscriptionId }
            }));

            if (subscriptionResult.Item) {
                const currentStorage = subscriptionResult.Item.workspaceBilling?.usage?.storage || 0;
                const newStorage = currentStorage + fileSize;

                await dynamoDbClient.send(new UpdateCommand({
                    TableName: process.env.SUBSCRIPTIONS_TABLE || '',
                    Key: { fileId: subscriptionId },
                    UpdateExpression: "SET workspaceBilling.#usage.#storage = :storage, updatedAt = :updatedAt",
                    ExpressionAttributeNames: {
                        "#usage": "usage",
                        "#storage": "storage"
                    },
                    ExpressionAttributeValues: {
                        ":storage": newStorage,
                        ":updatedAt": timestamp
                    }
                }));

                console.log(`Updated subscription storage usage: ${newStorage}`);
            }
        }

        console.log(`Invoking deployment Lambda for redeployment: ${appId}`);

        // Invoke Lambda synchronously to handle redeployment and get jobId
        const deploymentEvent = {
            type: 'redeploy',
            userId: userId,
            s3Url: s3Url,
            appId: appId,
            branchName: branchName
        };

        const invokeCommand = new InvokeCommand({
            FunctionName: `ppc-main-${process.env.STAGE || 'dev'}-deploymentHandler`,
            InvocationType: 'RequestResponse', // Synchronous invocation to get jobId
            Payload: JSON.stringify(deploymentEvent)
        });

        const lambdaResponse = await lambdaClient.send(invokeCommand);
        
        // Parse Lambda response
        let deploymentResult: any = {};
        if (lambdaResponse.Payload) {
            const payloadString = new TextDecoder().decode(lambdaResponse.Payload);
            deploymentResult = JSON.parse(payloadString);
        }

        console.log(`Redeployment Lambda completed for app: ${appId}`);

        // Return success response with jobId
        return res.status(202).json({
            message: "Redeployment initiated successfully. Use the status endpoint to check progress.",
            data: {
                appId: appId,
                branchName: branchName,
                s3Url: s3Url,
                jobId: deploymentResult.jobId,
                status: deploymentResult.status || "PENDING",
                note: "Redeployment is being processed. Check status using GET /deployment/status/:appId/:branchName"
            }
        });

    } catch (error: any) {
        console.error("Error redeploying Amplify app:", error);

        // Handle specific AWS errors
        if (error.name === "NotFoundException") {
            return res.status(404).json({
                error: "App or branch not found. Please verify appId and branchName.",
                details: error.message
            });
        }

        if (error.name === "LimitExceededException") {
            return res.status(429).json({
                error: "Rate limit exceeded. Please try again later.",
                details: error.message
            });
        }

        if (error.name === "BadRequestException") {
            return res.status(400).json({
                error: "Invalid request parameters",
                details: error.message
            });
        }

        return res.status(500).json({
            error: "Failed to redeploy Amplify app",
            details: error.message
        });
    }
};

export const getDeploymentStatus = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId;

        if (!userId) {
            return res.status(401).json({ error: "Unauthorized - userId not found" });
        }

        const { appId, branchName } = req.params;

        if (!appId || !branchName) {
            return res.status(400).json({
                error: "Missing required parameters. Please provide appId and branchName"
            });
        }

        // List jobs to get the latest job for the branch
        const listJobsCommand = new ListJobsCommand({
            appId: appId,
            branchName: branchName,
            maxResults: 1 // Get only the latest job
        });

        const listJobsResponse = await amplifyClient.send(listJobsCommand);
        const jobSummaries = listJobsResponse.jobSummaries;

        if (!jobSummaries || jobSummaries.length === 0) {
            return res.status(404).json({
                error: "No deployment found for this app and branch",
                details: "No jobs found. The deployment may not have started yet."
            });
        }

        const latestJobSummary = jobSummaries[0];
        
        // Get detailed job information
        const getJobCommand = new GetJobCommand({
            appId: appId,
            branchName: branchName,
            jobId: latestJobSummary.jobId!
        });

        const jobResponse = await amplifyClient.send(getJobCommand);
        const job = jobResponse.job;

        return res.status(200).json({
            message: "Deployment status retrieved successfully",
            data: {
                appId: appId,
                branchName: branchName,
                jobId: job?.summary?.jobId || latestJobSummary.jobId,
                status: job?.summary?.status || latestJobSummary.status,
                jobType: job?.summary?.jobType,
                startTime: job?.summary?.startTime || latestJobSummary.startTime,
                endTime: job?.summary?.endTime || latestJobSummary.endTime,
                steps: job?.steps?.map(step => ({
                    stepName: step.stepName,
                    status: step.status,
                    startTime: step.startTime,
                    endTime: step.endTime,
                    logUrl: step.logUrl
                })),
                urls: {
                    amplifyConsole: `https://console.aws.amazon.com/amplify/home?region=${process.env.REGION || 'us-east-1'}#/${appId}/${branchName}/${job?.summary?.jobId || latestJobSummary.jobId}`,
                    appUrl: `https://${branchName}.${appId}.amplifyapp.com`
                }
            }
        });

    } catch (error: any) {
        console.error("Error getting deployment status:", error);

        if (error.name === "NotFoundException") {
            return res.status(404).json({
                error: "App, branch, or job not found",
                details: error.message
            });
        }

        return res.status(500).json({
            error: "Failed to get deployment status",
            details: error.message
        });
    }
};
