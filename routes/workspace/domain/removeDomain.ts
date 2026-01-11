import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { invalidateWorkspaceCache } from "../../../shared/utils/cache";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE || "";

export const removeDomain = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).userId;
    const { workspaceId, websiteId, domainId } = req.params;

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized - userId not found" });
    }

    if (!workspaceId || !websiteId || !domainId) {
      return res.status(400).json({ error: "Workspace ID, Website ID, and Domain ID are required" });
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
    let domains = currentWebsite.domain || [];

    // Convert domain to array if it's a string (migration)
    if (typeof domains === "string") {
      return res.status(400).json({ error: "Cannot remove domain - domain format needs migration" });
    }

    // Find domain index
    const domainIndex = domains.findIndex((d: any) => d.id === domainId);

    if (domainIndex === -1) {
      return res.status(404).json({ error: "Domain not found in this website" });
    }

    // Remove domain from array
    const updatedDomains = domains.filter((d: any) => d.id !== domainId);
    const timestamp = new Date().toISOString();

    // Update website
    const updatedWebsite = {
      ...currentWebsite,
      domain: updatedDomains,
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
      message: "Domain removed successfully",
      deletedDomainId: domainId,
    });
  } catch (error) {
    console.error("Error removing domain:", error);
    return res.status(500).json({
      error: "Could not remove domain",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
};