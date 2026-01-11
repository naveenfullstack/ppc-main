import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { v4 as uuidv4 } from "uuid";
import { invalidateWorkspaceCache } from "../../../shared/utils/cache";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE || "";

interface Website {
  id: string;
  name: string;
  slug: string;
  description: string;
  tags: string[];
  domain: { url: string; verified?: boolean }[];
  visits: number;
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

export const addWebsite = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).userId;
    const { workspaceId } = req.params;
    const { name, slug, description, tags } = req.body;

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized - userId not found" });
    }

    if (!workspaceId) {
      return res.status(400).json({ error: "Workspace ID is required" });
    }

    // Validate required fields
    if (!name || !slug) {
      return res.status(400).json({
        error: "Missing required fields",
        required: ["name", "slug"]
      });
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

    const timestamp = new Date().toISOString();
    const website: Website = {
      id: uuidv4(),
      name,
      slug,
      description: description || "",
      tags: tags || [],
      domain: [],
      visits: 0,
      published: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    // Get existing websites or initialize empty array
    const currentWebsites = existingWorkspace.Item.websites || [];

    // Check for duplicate slug
    const slugExists = currentWebsites.some((w: Website) => w.slug === slug);
    if (slugExists) {
      return res.status(400).json({ error: "A website with this slug already exists in this workspace" });
    }

    // Add new website to array
    const updatedWebsites = [...currentWebsites, website];

    // Update workspace with new websites array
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

    return res.status(201).json({
      message: "Website added successfully",
      website,
    });
  } catch (error) {
    console.error("Error adding website:", error);
    return res.status(500).json({
      error: "Could not add website",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
};
