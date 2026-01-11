import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { v4 as uuidv4 } from "uuid";
import { invalidateWorkspaceCache } from "../../../shared/utils/cache";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE || "";

interface SEOPath {
  id: string;
  path: string;
  createdAt: string;
  updatedAt: string;
}

export const addSeo = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).userId;
    const { workspaceId, websiteId } = req.params;
    const { path } = req.body;

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized - userId not found" });
    }

    if (!workspaceId || !websiteId) {
      return res.status(400).json({ error: "Workspace ID and Website ID are required" });
    }

    if (!path) {
      return res.status(400).json({
        error: "Missing required field",
        required: ["path"]
      });
    }

    // Ensure path is an array
    const pathArray = Array.isArray(path) ? path : [path];

    if (pathArray.length === 0) {
      return res.status(400).json({ error: "At least one path is required" });
    }

    // Validate all paths format
    for (const p of pathArray) {
      if (typeof p !== 'string' || !p.startsWith('/')) {
        return res.status(400).json({ error: `Invalid path format: "${p}". All paths must start with /` });
      }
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
    const timestamp = new Date().toISOString();

    // Get existing SEO paths or initialize empty array
    let seoPaths = currentWebsite.seo || [];

    // Check for duplicate paths and create new ones
    const newSeoPaths: SEOPath[] = [];
    const duplicatePaths: string[] = [];

    for (const p of pathArray) {
      const pathExists = seoPaths.some((s: SEOPath) => s.path === p);
      if (pathExists) {
        duplicatePaths.push(p);
      } else {
        newSeoPaths.push({
          id: uuidv4(),
          path: p,
          createdAt: timestamp,
          updatedAt: timestamp,
        });
      }
    }

    if (newSeoPaths.length === 0) {
      return res.status(400).json({ 
        error: "All provided paths already exist for this website",
        duplicates: duplicatePaths
      });
    }

    // Add new SEO paths to array
    const updatedSeoPaths = [...seoPaths, ...newSeoPaths];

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

    return res.status(201).json({
      message: `${newSeoPaths.length} SEO path(s) added successfully`,
      seoPaths: newSeoPaths,
      added: newSeoPaths.length,
      skipped: duplicatePaths.length,
      duplicates: duplicatePaths.length > 0 ? duplicatePaths : undefined
    });
  } catch (error) {
    console.error("Error adding SEO path:", error);
    return res.status(500).json({
      error: "Could not add SEO path",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
};