import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { v4 as uuidv4 } from "uuid";
import { invalidateWorkspaceCache } from "../../../shared/utils/cache";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE || "";

interface Domain {
    id: string;
    name: string;
    zoneId: string;
    environment: string;
    createdAt: string;
    updatedAt: string;
}

export const addDomain = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId;
        const { workspaceId, websiteId } = req.params;
        const { name, zoneId, environment } = req.body;

        if (!userId) {
            return res.status(401).json({ error: "Unauthorized - userId not found" });
        }

        if (!workspaceId || !websiteId) {
            return res.status(400).json({ error: "Workspace ID and Website ID are required" });
        }

        if (!name || !zoneId || !environment) {
            return res.status(400).json({
                error: "Missing required fields",
                required: ["name", "zoneId", "environment"]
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

        const currentWebsites = existingWorkspace.Item.websites || [];
        const websiteIndex = currentWebsites.findIndex((w: any) => w.id === websiteId);

        if (websiteIndex === -1) {
            return res.status(404).json({ error: "Website not found in this workspace" });
        }

        const currentWebsite = currentWebsites[websiteIndex];
        const timestamp = new Date().toISOString();

        // Convert domain to array if it's a string (migration)
        let domains = currentWebsite.domain || [];
        if (typeof domains === "string") {
            domains = domains ? [{ id: uuidv4(), name: domains, zoneId: domains, environment: "production", createdAt: timestamp, updatedAt: timestamp }] : [];
        }

        // Create new domain
        const newDomain: Domain = {
            id: uuidv4(),
            name,
            zoneId,
            environment,
            createdAt: timestamp,
            updatedAt: timestamp,
        };

        // Add domain to array
        const updatedDomains = [...domains, newDomain];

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

        return res.status(201).json({
            message: "Domain added successfully",
            domain: newDomain,
        });
    } catch (error) {
        console.error("Error adding domain:", error);
        return res.status(500).json({
            error: "Could not add domain",
            details: error instanceof Error ? error.message : "Unknown error",
        });
    }
};