import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand } from "@aws-sdk/lib-dynamodb";
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const dynamoClient = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(dynamoClient);

const s3Client = new S3Client({
    region: process.env.REGION || "us-east-1",
});

const ASSETS_TABLE = process.env.ASSETS_TABLE || "";
const BUCKET_NAME = process.env.S3_BUCKET_NAME || "";

/**
 * Generate a signed URL for an asset
 * @param assetId - The ID of the asset
 * @param expiresIn - URL expiration time in seconds (default: 7200 = 2 hours)
 * @returns Signed URL or null if failed
 */
export const generateSignedUrl = async (
    assetId: string,
    expiresIn: number = 7200
): Promise<string | null> => {
    if (!assetId) {
        console.log('No assetId provided');
        return null;
    }

    if (!BUCKET_NAME) {
        console.error('S3_BUCKET_NAME environment variable is not set');
        return null;
    }

    if (!ASSETS_TABLE) {
        console.error('ASSETS_TABLE environment variable is not set');
        return null;
    }

    try {
        console.log(`Generating signed URL for assetId: ${assetId}`);
        console.log(`Using ASSETS_TABLE: ${ASSETS_TABLE}`);
        console.log(`Using BUCKET_NAME: ${BUCKET_NAME}`);

        // Get asset details from DynamoDB to retrieve the actual S3 key
        const assetParams = {
            TableName: ASSETS_TABLE,
            Key: { assetId },
        };

        const assetResult = await dynamoDbClient.send(new GetCommand(assetParams));

        if (!assetResult.Item) {
            console.error(`Asset not found in DynamoDB for assetId: ${assetId}`);
            return null;
        }

        console.log(`Asset found in DynamoDB:`, JSON.stringify(assetResult.Item, null, 2));

        if (!assetResult.Item.s3Key) {
            console.error(`Asset found but no s3Key field for assetId: ${assetId}`);
            return null;
        }

        const s3Key = assetResult.Item.s3Key;
        console.log(`Using S3 key: ${s3Key}`);

        const command = new GetObjectCommand({
            Bucket: BUCKET_NAME,
            Key: s3Key,
        });

        // Generate signed URL
        const signedUrl = await getSignedUrl(s3Client, command, { expiresIn });
        console.log(`Successfully generated signed URL for assetId: ${assetId}`);
        return signedUrl;
    } catch (error) {
        console.error(`Error generating signed URL for assetId ${assetId}:`, error);
        return null;
    }
};

/**
 * Generate signed URLs for multiple assets
 * @param assetIds - Array of asset IDs
 * @param expiresIn - URL expiration time in seconds (default: 7200 = 2 hours)
 * @returns Map of assetId to signed URL
 */
export const generateSignedUrls = async (
    assetIds: string[],
    expiresIn: number = 7200
): Promise<Map<string, string | null>> => {
    const urlMap = new Map<string, string | null>();

    await Promise.all(
        assetIds.map(async (assetId) => {
            const url = await generateSignedUrl(assetId, expiresIn);
            urlMap.set(assetId, url);
        })
    );

    return urlMap;
};

/**
 * Add signed URLs to objects containing assetId fields
 * @param data - Single object or array of objects with assetId field
 * @param assetIdField - Name of the field containing the assetId (default: 'assetId')
 * @param urlField - Name of the field to add the signed URL to (default: 'assetUrl')
 * @param expiresIn - URL expiration time in seconds (default: 7200 = 2 hours)
 * @returns Data with signed URLs added
 */
export const attachSignedUrls = async <T extends Record<string, any>>(
    data: T | T[],
    assetIdField: string = 'assetId',
    urlField: string = 'assetUrl',
    expiresIn: number = 7200
): Promise<T | T[]> => {
    const isArray = Array.isArray(data);
    const items = isArray ? data : [data];

    const enrichedItems = await Promise.all(
        items.map(async (item) => {
            const assetId = item[assetIdField];
            if (assetId) {
                const signedUrl = await generateSignedUrl(assetId, expiresIn);
                return { ...item, [urlField]: signedUrl };
            }
            return { ...item, [urlField]: null };
        })
    );

    return isArray ? enrichedItems : enrichedItems[0];
};
