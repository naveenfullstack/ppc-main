import { Handler } from "aws-lambda";
import {
    AmplifyClient,
    CreateAppCommand,
    CreateBranchCommand,
    CreateDeploymentCommand,
    StartDeploymentCommand
} from "@aws-sdk/client-amplify";
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { Readable } from "stream";

const amplifyClient = new AmplifyClient({ region: process.env.REGION || "us-east-1" });
const s3Client = new S3Client({ region: process.env.REGION || "us-east-1" });
const dynamoClient = new DynamoDBClient({ region: process.env.REGION || "us-east-1" });
const dynamoDbClient = DynamoDBDocumentClient.from(dynamoClient);

interface DeploymentEvent {
    type: 'create' | 'redeploy';
    userId: string;
    s3Url: string;
    appName?: string;
    branchName: string;
    workspaceId?: string;
    websiteId?: string;
    appId?: string;
}

export const handler: Handler = async (event: DeploymentEvent) => {
    console.log('Deployment handler invoked:', JSON.stringify(event));

    try {
        if (event.type === 'create') {
            return await handleCreateDeployment(event);
        } else if (event.type === 'redeploy') {
            return await handleRedeployment(event);
        } else {
            throw new Error(`Unknown deployment type: ${event.type}`);
        }
    } catch (error: any) {
        console.error('Deployment handler error:', error);
        throw error;
    }
};

async function handleCreateDeployment(event: DeploymentEvent) {
    const { appName, branchName, workspaceId, websiteId, userId, s3Url } = event;

    if (!appName) {
        throw new Error('appName is required for create deployment');
    }

    if (!workspaceId || !websiteId) {
        throw new Error('workspaceId and websiteId are required for create deployment');
    }

    console.log(`Creating Amplify app: ${appName}`);

    // Create Amplify App with Next.js configuration
    const createAppCommand = new CreateAppCommand({
        name: appName,
        description: `Amplify app for ${appName} - Workspace: ${workspaceId || 'N/A'}`,
        platform: "WEB_COMPUTE",
        enableBranchAutoBuild: true,
        enableBranchAutoDeletion: false,
        enableBasicAuth: false,
        buildSpec: `version: 1
frontend:
  phases:
    preBuild:
      commands:
        - npm install
    build:
      commands:
        - npm run build
  artifacts:
    baseDirectory: .next
    files:
      - '**/*'
  cache:
    paths:
      - node_modules/**/*
      - .next/cache/**/*`,
        customRules: [
            {
                source: '/<*>',
                target: '/index.html',
                status: '404-200'
            }
        ],
        tags: {
            workspaceId: workspaceId || '',
            websiteId: websiteId || '',
            userId: userId,
            createdAt: new Date().toISOString()
        }
    });

    const createAppResponse = await amplifyClient.send(createAppCommand);
    const app = createAppResponse.app;

    if (!app || !app.appId) {
        throw new Error("Failed to create Amplify app");
    }

    console.log(`Amplify app created: ${app.appId}`);

    // Update workspace with appId (as array for multiple environments)
    try {
        // Get current workspace
        const workspaceResult = await dynamoDbClient.send(new GetCommand({
            TableName: process.env.WORKSPACE_TABLE || '',
            Key: { workspaceId: workspaceId }
        }));

        if (workspaceResult.Item && workspaceResult.Item.websites) {
            const websites = workspaceResult.Item.websites;
            const websiteIndex = websites.findIndex((w: any) => w.id === websiteId);

            if (websiteIndex !== -1) {
                const website = websites[websiteIndex];
                let deployments: any[] = [];

                // Check if old deployment exists (as object) and convert to array
                if (website.deployment && !Array.isArray(website.deployment)) {
                    console.log(`Converting old deployment object to array format for website ${websiteId}`);
                    // Keep old deployment data by converting it to array
                    deployments = [{
                        appId: website.deployment.appId,
                        appName: website.deployment.appName,
                        defaultDomain: website.deployment.defaultDomain,
                        branchName: website.deployment.branchName,
                        deployedAt: website.deployment.deployedAt
                    }];
                } else if (Array.isArray(website.deployment)) {
                    // Already an array, use existing deployments
                    deployments = website.deployment;
                }

                // Add new deployment to array
                const newDeployment = {
                    appId: app.appId,
                    appName: app.name,
                    defaultDomain: app.defaultDomain,
                    branchName: branchName,
                    deployedAt: new Date().toISOString()
                };

                // Check if deployment with same branchName exists, replace it
                const existingIndex = deployments.findIndex((d: any) => d.branchName === branchName);
                if (existingIndex !== -1) {
                    deployments[existingIndex] = newDeployment;
                } else {
                    deployments.push(newDeployment);
                }

                // Update website with deployments array
                await dynamoDbClient.send(new UpdateCommand({
                    TableName: process.env.WORKSPACE_TABLE || '',
                    Key: { workspaceId: workspaceId },
                    UpdateExpression: `SET websites[${websiteIndex}].deployments = :deployments, updatedAt = :updatedAt`,
                    ExpressionAttributeValues: {
                        ':deployments': deployments,
                        ':updatedAt': new Date().toISOString()
                    }
                }));

                console.log(`Updated workspace ${workspaceId} website ${websiteId} with deployment for branch ${branchName}`);
            } else {
                console.error(`Website ${websiteId} not found in workspace ${workspaceId}`);
            }
        }
    } catch (error) {
        console.error('Error updating workspace with appId:', error);
        // Continue deployment even if workspace update fails
    }

    // Create Branch with Next.js configuration
    const createBranchCommand = new CreateBranchCommand({
        appId: app.appId,
        branchName: branchName,
        description: `Branch ${branchName} for ${appName}`,
        enableAutoBuild: true,
        enableBasicAuth: false,
        framework: 'Next.js - SSR',
        stage: 'PRODUCTION',
        environmentVariables: {
            '_LIVE_PACKAGE_UPDATES': '[{"pkg":"next-version","type":"internal","version":"latest"}]'
        },
        tags: {
            workspaceId: workspaceId || '',
            userId: userId
        }
    });

    const createBranchResponse = await amplifyClient.send(createBranchCommand);
    const branch = createBranchResponse.branch;

    console.log(`Branch created: ${branchName}`);

    // Parse S3 URL to get bucket and key
    const s3UrlPattern = /^s3:\/\/([^\/]+)\/(.+)$/;
    const match = s3Url.match(s3UrlPattern);
    if (!match) {
        throw new Error(`Invalid S3 URL format: ${s3Url}`);
    }
    const bucketName = match[1];
    const s3Key = match[2];

    console.log(`Downloading deployment file from S3: ${bucketName}/${s3Key}`);

    // Download ZIP from our S3
    const getObjectCommand = new GetObjectCommand({
        Bucket: bucketName,
        Key: s3Key
    });

    const s3Response = await s3Client.send(getObjectCommand);

    if (!s3Response.Body) {
        throw new Error('No file body returned from S3');
    }

    // Convert stream to buffer
    const chunks: Buffer[] = [];
    const stream = s3Response.Body as Readable;

    for await (const chunk of stream) {
        chunks.push(Buffer.from(chunk));
    }

    const fileBuffer = Buffer.concat(chunks);
    console.log(`Downloaded file size: ${fileBuffer.length} bytes`);

    // Create Deployment from S3
    const createDeploymentCommand = new CreateDeploymentCommand({
        appId: app.appId,
        branchName: branchName
    });

    const createDeploymentResponse = await amplifyClient.send(createDeploymentCommand);
    const jobId = createDeploymentResponse.jobId;
    const zipUploadUrl = createDeploymentResponse.zipUploadUrl;

    console.log(`Deployment created with jobId: ${jobId}`);

    if (!zipUploadUrl) {
        throw new Error('No upload URL provided by Amplify');
    }

    // Upload ZIP to Amplify's provided URL
    console.log(`Uploading ZIP to Amplify upload URL`);
    const uploadResponse = await fetch(zipUploadUrl, {
        method: 'PUT',
        body: fileBuffer,
        headers: {
            'Content-Type': 'application/zip'
        }
    });

    if (!uploadResponse.ok) {
        throw new Error(`Failed to upload to Amplify: ${uploadResponse.statusText}`);
    }

    console.log(`ZIP uploaded successfully to Amplify`);

    // Start Deployment
    const startDeploymentCommand = new StartDeploymentCommand({
        appId: app.appId,
        branchName: branchName,
        jobId: jobId
    });

    const startDeploymentResponse = await amplifyClient.send(startDeploymentCommand);
    const jobSummary = startDeploymentResponse.jobSummary;

    console.log(`Deployment started successfully`);

    return {
        success: true,
        appId: app.appId,
        appName: app.name,
        defaultDomain: app.defaultDomain,
        branchName: branch?.branchName,
        websiteId: websiteId,
        jobId: jobSummary?.jobId,
        status: jobSummary?.status,
        startTime: jobSummary?.startTime
    };
}

async function handleRedeployment(event: DeploymentEvent) {
    const { appId, branchName, s3Url } = event;

    if (!appId) {
        throw new Error('appId is required for redeployment');
    }

    console.log(`Starting redeployment for app ${appId}, branch ${branchName}`);

    // Parse S3 URL to get bucket and key
    const s3UrlPattern = /^s3:\/\/([^\/]+)\/(.+)$/;
    const match = s3Url.match(s3UrlPattern);
    if (!match) {
        throw new Error(`Invalid S3 URL format: ${s3Url}`);
    }
    const bucketName = match[1];
    const s3Key = match[2];

    console.log(`Downloading deployment file from S3: ${bucketName}/${s3Key}`);

    // Download ZIP from our S3
    const getObjectCommand = new GetObjectCommand({
        Bucket: bucketName,
        Key: s3Key
    });

    const s3Response = await s3Client.send(getObjectCommand);

    if (!s3Response.Body) {
        throw new Error('No file body returned from S3');
    }

    // Convert stream to buffer
    const chunks: Buffer[] = [];
    const stream = s3Response.Body as Readable;

    for await (const chunk of stream) {
        chunks.push(Buffer.from(chunk));
    }

    const fileBuffer = Buffer.concat(chunks);
    console.log(`Downloaded file size: ${fileBuffer.length} bytes`);

    // Create Deployment from S3
    const createDeploymentCommand = new CreateDeploymentCommand({
        appId: appId,
        branchName: branchName
    });

    const createDeploymentResponse = await amplifyClient.send(createDeploymentCommand);
    const jobId = createDeploymentResponse.jobId;
    const zipUploadUrl = createDeploymentResponse.zipUploadUrl;

    console.log(`Deployment created with jobId: ${jobId}`);

    if (!zipUploadUrl) {
        throw new Error('No upload URL provided by Amplify');
    }

    // Upload ZIP to Amplify's provided URL
    console.log(`Uploading ZIP to Amplify upload URL`);
    const uploadResponse = await fetch(zipUploadUrl, {
        method: 'PUT',
        body: fileBuffer,
        headers: {
            'Content-Type': 'application/zip'
        }
    });

    if (!uploadResponse.ok) {
        throw new Error(`Failed to upload to Amplify: ${uploadResponse.statusText}`);
    }

    console.log(`ZIP uploaded successfully to Amplify`);

    // Start Deployment with new source
    const startDeploymentCommand = new StartDeploymentCommand({
        appId: appId,
        branchName: branchName,
        jobId: jobId
    });

    const startDeploymentResponse = await amplifyClient.send(startDeploymentCommand);
    const jobSummary = startDeploymentResponse.jobSummary;

    console.log(`Redeployment started successfully`);

    return {
        success: true,
        appId: appId,
        branchName: branchName,
        jobId: jobSummary?.jobId,
        status: jobSummary?.status,
        startTime: jobSummary?.startTime
    };
}
