import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand } from "@aws-sdk/lib-dynamodb";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE || "";

export const getWebsites = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).userId;
    const { workspaceId } = req.params;

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized - userId not found" });
    }

    if (!workspaceId) {
      return res.status(400).json({ error: "Workspace ID is required" });
    }

    // Get workspace
    const getParams = {
      TableName: WORKSPACE_TABLE,
      Key: { workspaceId },
    };

    const result = await dynamoDbClient.send(new GetCommand(getParams));

    if (!result.Item) {
      return res.status(404).json({ error: "Workspace not found" });
    }

    // Check if user is a super admin
    const superAdmins = result.Item.superAdmins || [];
    if (!superAdmins.includes(userId)) {
      return res.status(403).json({ error: "Forbidden - You don't have permission to access this workspace" });
    }

    const websites = result.Item.websites || [];

    return res.status(200).json({
      workspaceId,
      websites,
      count: websites.length,
    });
  } catch (error) {
    console.error("Error getting websites:", error);
    return res.status(500).json({
      error: "Could not get websites",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
};
