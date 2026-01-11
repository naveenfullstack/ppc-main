import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { invalidateWorkspaceCache } from "../../../shared/utils/cache";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE || "";

export const deleteSeo = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).userId;
    const { workspaceId, websiteId, seoId } = req.params;

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized - userId not found" });
    }

    if (!workspaceId || !websiteId || !seoId) {
      return res.status(400).json({ error: "Workspace ID, Website ID, and SEO ID are required" });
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

    const currentWebsites = existingWorkspace.Item.websites || [];
    const websiteIndex = currentWebsites.findIndex((w: any) => w.id === websiteId);

    if (websiteIndex === -1) {
      return res.status(404).json({ error: "Website not found in this workspace" });
    }

    const currentWebsite = currentWebsites[websiteIndex];
    let seoPaths = currentWebsite.seo || [];

    // Find SEO path index
    const seoIndex = seoPaths.findIndex((s: any) => s.id === seoId);

    if (seoIndex === -1) {
      return res.status(404).json({ error: "SEO path not found in this website" });
    }

    // Remove SEO path from array
    const updatedSeoPaths = seoPaths.filter((s: any) => s.id !== seoId);
    const timestamp = new Date().toISOString();

    // Update website
    const updatedWebsite = {
      ...currentWebsite,
      seo: updatedSeoPaths,
      updatedAt: timestamp,
    };

    const updatedWebsites = [...currentWebsites];
    updatedWebsites[websiteIndex] = updatedWebsite;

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
    invalidateWorkspaceCache(workspaceId, []);

    return res.status(200).json({
      message: "SEO path removed successfully",
      deletedSeoId: seoId,
    });
  } catch (error) {
    console.error("Error removing SEO path:", error);
    return res.status(500).json({
      error: "Could not remove SEO path",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
};