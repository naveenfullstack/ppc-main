import { Request, Response } from "express";
import { S3Client, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, DeleteCommand } from "@aws-sdk/lib-dynamodb";

const s3Client = new S3Client({ region: process.env.REGION || "us-east-1" });
const dynamoClient = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(dynamoClient);

const ASSETS_TABLE = process.env.ASSETS_TABLE || "";
const S3_BUCKET = process.env.S3_BUCKET_NAME || "";

export const deleteAsset = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).userId;
    const { id } = req.params;

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized - userId not found" });
    }

    if (!id) {
      return res.status(400).json({ error: "Asset ID is required" });
    }

    // Get asset details from DynamoDB
    const getParams = {
      TableName: ASSETS_TABLE,
      Key: { assetId: id },
    };

    const assetResult = await dynamoDbClient.send(new GetCommand(getParams));

    if (!assetResult.Item) {
      return res.status(404).json({ error: "Asset not found" });
    }

    const asset = assetResult.Item;

    // Check if user has permission to delete (uploaded by user or is super admin of workspace)
    if (asset.uploadedBy !== userId) {
      return res.status(403).json({
        error: "Forbidden - You don't have permission to delete this asset",
      });
    }

    // Delete from S3
    try {
      const deleteS3Params = {
        Bucket: S3_BUCKET,
        Key: asset.s3Key,
      };

      await s3Client.send(new DeleteObjectCommand(deleteS3Params));
    } catch (s3Error) {
      console.error("S3 delete error:", s3Error);
      return res.status(500).json({
        error: "Failed to delete file from S3",
        details: s3Error instanceof Error ? s3Error.message : "Unknown error",
      });
    }

    // Delete from DynamoDB
    try {
      const deleteDbParams = {
        TableName: ASSETS_TABLE,
        Key: { assetId: id },
      };

      await dynamoDbClient.send(new DeleteCommand(deleteDbParams));
    } catch (dbError) {
      console.error("DynamoDB delete error:", dbError);
      return res.status(500).json({
        error: "File deleted from S3 but failed to remove metadata",
        details: dbError instanceof Error ? dbError.message : "Unknown error",
      });
    }

    return res.status(200).json({
      message: "Asset deleted successfully",
      assetId: id,
    });
  } catch (error) {
    console.error("Error deleting asset:", error);
    return res.status(500).json({
      error: "Could not delete asset",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
};
