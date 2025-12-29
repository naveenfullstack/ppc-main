import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { invalidateWorkspaceCache } from "../../../shared/utils/cache";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE || "";

export const deleteWebsite = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).userId;
    const { workspaceId, websiteId } = req.params;

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized - userId not found" });
    }

    if (!workspaceId || !websiteId) {
      return res.status(400).json({ error: "Workspace ID and Website ID are required" });
    }

    // Check if workspace exists
    const getParams = {
      TableName: WORKSPACE_TABLE,
      Key: { workspaceId },
    };

    const existingWorkspace = await dynamoDbClient.send(new GetCommand(getParams));

    if (!existingWorkspace.Item) {
      return res.status(404).json({ error: "Workspace not found" });
    }

    // Check if user is a super admin
    const superAdmins = existingWorkspace.Item.superAdmins || [];
    if (!superAdmins.includes(userId)) {
      return res.status(403).json({ error: "Forbidden - You don't have permission to modify this workspace" });
    }

    const currentWebsites = existingWorkspace.Item.websites || [];
    const websiteIndex = currentWebsites.findIndex((w: any) => w.id === websiteId);

    if (websiteIndex === -1) {
      return res.status(404).json({ error: "Website not found in this workspace" });
    }

    // Remove website from array
    const updatedWebsites = currentWebsites.filter((w: any) => w.id !== websiteId);

    const timestamp = new Date().toISOString();

    // Update workspace
    const updateParams = {
      TableName: WORKSPACE_TABLE,
      Key: { workspaceId },
      UpdateExpression: "SET websites = :websites, updatedAt = :updatedAt",
      ExpressionAttributeValues: {
        ":websites": updatedWebsites,
        ":updatedAt": timestamp,
      },
      ReturnValues: "ALL_NEW" as const,
    };

    await dynamoDbClient.send(new UpdateCommand(updateParams));

    // Invalidate cache
    invalidateWorkspaceCache(workspaceId, superAdmins);

    return res.status(200).json({
      message: "Website deleted successfully",
      deletedWebsiteId: websiteId,
    });
  } catch (error) {
    console.error("Error deleting website:", error);
    return res.status(500).json({
      error: "Could not delete website",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
};
