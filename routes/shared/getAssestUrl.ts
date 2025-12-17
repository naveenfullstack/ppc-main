import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";

const dynamoClient = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(dynamoClient);

const ASSETS_TABLE = process.env.ASSETS_TABLE || "";

// Get asset by ID
export const getAssetById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({ error: "Asset ID is required" });
    }

    const params = {
      TableName: ASSETS_TABLE,
      Key: { assetId: id },
    };

    const result = await dynamoDbClient.send(new GetCommand(params));

    if (!result.Item) {
      return res.status(404).json({ error: "Asset not found" });
    }

    return res.status(200).json({
      message: "Asset retrieved successfully",
      asset: result.Item,
    });
  } catch (error) {
    console.error("Error retrieving asset:", error);
    return res.status(500).json({
      error: "Could not retrieve asset",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
};

// Get all assets (optionally filter by workspace or user)
export const getAllAssets = async (req: Request, res: Response) => {
  try {
    const { workspaceId, userId } = req.query;

    let params: any = {
      TableName: ASSETS_TABLE,
    };

    // Add filters if provided
    if (workspaceId || userId) {
      const filterExpressions: string[] = [];
      const expressionValues: Record<string, any> = {};

      if (workspaceId) {
        filterExpressions.push("workspaceId = :workspaceId");
        expressionValues[":workspaceId"] = workspaceId;
      }

      if (userId) {
        filterExpressions.push("uploadedBy = :userId");
        expressionValues[":userId"] = userId;
      }

      params.FilterExpression = filterExpressions.join(" AND ");
      params.ExpressionAttributeValues = expressionValues;
    }

    const result = await dynamoDbClient.send(new ScanCommand(params));

    return res.status(200).json({
      message: "Assets retrieved successfully",
      assets: result.Items || [],
      count: result.Items?.length || 0,
    });
  } catch (error) {
    console.error("Error retrieving assets:", error);
    return res.status(500).json({
      error: "Could not retrieve assets",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
};
