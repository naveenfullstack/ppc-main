import { S3Event } from "aws-lambda";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand } from "@aws-sdk/lib-dynamodb";
import { S3Client, HeadObjectCommand } from "@aws-sdk/client-s3";

const dynamoClient = new DynamoDBClient({
    region: process.env.REGION || "us-east-1",
});
const dynamoDbClient = DynamoDBDocumentClient.from(dynamoClient);

const s3Client = new S3Client({
    region: process.env.REGION || "us-east-1",
});

const ASSETS_TABLE = process.env.ASSETS_TABLE || "";
const S3_BUCKET = process.env.S3_BUCKET_NAME || "";

export const handler = async (event: S3Event): Promise<void> => {
    console.log("S3 Event received:", JSON.stringify(event, null, 2));

    for (const record of event.Records) {
        try {
            const bucket = record.s3.bucket.name;
            const key = decodeURIComponent(record.s3.object.key.replace(/\+/g, " "));

            // Only process files in the assets/ folder
            if (!key.startsWith("assets/")) {
                console.log(`Skipping non-asset file: ${key}`);
                continue;
            }

            console.log(`Processing S3 object: ${bucket}/${key}`);

            // Get object metadata
            const headCommand = new HeadObjectCommand({
                Bucket: bucket,
                Key: key,
            });

            const headResponse = await s3Client.send(headCommand);
            const metadata = headResponse.Metadata || {};

            // Extract metadata
            const assetId = metadata.assetid || key.split("/").pop()?.split(".")[0] || "";
            const fileName = metadata.filename || key.split("/").pop() || "";
            const fileSize = parseInt(metadata.filesize || "0") || headResponse.ContentLength || 0;
            const fileType = metadata.filetype || headResponse.ContentType || "application/octet-stream";
            const uploadedBy = metadata.uploadedby || "";
            const uploadedAt = metadata.uploadedat || new Date().toISOString();

            // Generate S3 URL
            const s3Url = `https://${bucket}.s3.${process.env.REGION || "us-east-1"}.amazonaws.com/${key}`;

            // Save to DynamoDB
            const asset = {
                assetId,
                fileName,
                fileSize,
                fileType,
                s3Key: key,
                s3Url,
                uploadedBy,
                createdAt: uploadedAt,
                updatedAt: uploadedAt,
            };

            const dbParams = {
                TableName: ASSETS_TABLE,
                Item: asset,
            };

            await dynamoDbClient.send(new PutCommand(dbParams));
            console.log(`Successfully saved asset metadata to DynamoDB: ${assetId}`);
        } catch (error) {
            console.error(`Error processing S3 event:`, error);
            // Don't throw - continue processing other records
        }
    }
};
