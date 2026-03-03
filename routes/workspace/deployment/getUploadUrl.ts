import { Request, Response } from "express";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand } from "@aws-sdk/lib-dynamodb";
import { v4 as uuidv4 } from "uuid";

const s3Client = new S3Client({ region: process.env.REGION || "us-east-1" });
const dynamoClient = new DynamoDBClient({ region: process.env.REGION || "us-east-1" });
const dynamoDbClient = DynamoDBDocumentClient.from(dynamoClient);

export interface GetUploadUrlInput {
    workspaceId: string;
    websiteId?: string;
    appName: string;
    fileName: string;
    fileSize: number;
    deploymentType: 'create' | 'redeploy';
}

export const getDeploymentUploadUrl = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId;

        if (!userId) {
            return res.status(401).json({ error: "Unauthorized - userId not found" });
        }

        const { workspaceId, websiteId, appName, fileName, fileSize, deploymentType }: GetUploadUrlInput = req.body;

        // Validate required fields
        if (!workspaceId || !appName || !fileName || !fileSize || !deploymentType) {
            return res.status(400).json({
                error: "Missing required fields. Please provide workspaceId, appName, fileName, fileSize, and deploymentType"
            });
        }

        // Validate file size (500MB limit)
        const maxSize = 500 * 1024 * 1024;
        if (fileSize > maxSize) {
            return res.status(400).json({
                error: `File size exceeds maximum limit of 500MB. Your file is ${(fileSize / 1024 / 1024).toFixed(2)}MB`
            });
        }

        // Validate workspace exists
        const workspaceResult = await dynamoDbClient.send(new GetCommand({
            TableName: process.env.WORKSPACE_TABLE || '',
            Key: { workspaceId: workspaceId }
        }));

        if (!workspaceResult.Item) {
            return res.status(404).json({
                error: "Workspace not found. Please verify workspaceId."
            });
        }

        // Validate website exists if creating new deployment
        if (deploymentType === 'create' && websiteId) {
            const websites = workspaceResult.Item.websites || [];
            const websiteExists = websites.some((w: any) => w.id === websiteId);

            if (!websiteExists) {
                return res.status(404).json({
                    error: "Website not found in workspace. Please verify websiteId."
                });
            }
        }

        const bucketName = process.env.CLIENT_MEDIA_PRIVATE_BUCKET;

        if (!bucketName) {
            return res.status(500).json({
                error: "Bucket configuration missing. CLIENT_MEDIA_PRIVATE_BUCKET not set"
            });
        }

        // Generate unique file key
        const uniqueFileName = `${appName}-${Date.now()}.zip`;
        const s3Key = `${workspaceId}/deployments/${appName}/${uniqueFileName}`;
        const uploadId = uuidv4();

        // Create presigned URL for upload
        const putObjectCommand = new PutObjectCommand({
            Bucket: bucketName,
            Key: s3Key,
            ContentType: 'application/zip',
            Metadata: {
                workspaceid: workspaceId,
                userid: userId,
                appname: appName,
                ...(websiteId && { websiteid: websiteId }),
                uploadedat: new Date().toISOString(),
                assettype: deploymentType === 'create' ? 'deployment' : 'deployment-redeploy',
                uploadid: uploadId
            }
        });

        const presignedUrl = await getSignedUrl(s3Client, putObjectCommand, {
            expiresIn: 3600 // 1 hour
        });

        console.log(`Generated presigned URL for upload: ${s3Key}`);

        return res.status(200).json({
            message: "Upload URL generated successfully",
            data: {
                uploadUrl: presignedUrl,
                uploadId: uploadId,
                s3Key: s3Key,
                bucket: bucketName,
                expiresIn: 3600,
                contentType: 'application/zip',
                instructions: {
                    step1: "Upload the ZIP file to the uploadUrl using PUT request with Content-Type: application/zip",
                    step2: "After successful upload, call the deployment endpoint with the uploadId"
                }
            }
        });

    } catch (error: any) {
        console.error("Error generating upload URL:", error);

        return res.status(500).json({
            error: "Failed to generate upload URL",
            details: error.message
        });
    }
};
