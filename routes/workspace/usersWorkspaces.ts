import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, ScanCommand, GetCommand, BatchGetCommand } from "@aws-sdk/lib-dynamodb";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE || "";

// Get all workspaces (not filtered by user)
export const getUserWorkspaces = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId; // Set by auth middleware

        if (!userId) {
            return res.status(401).json({ error: "Unauthorized - userId not found" });
        }

        const params = {
            TableName: WORKSPACE_TABLE,
        };

        const result = await dynamoDbClient.send(new ScanCommand(params));

        return res.status(200).json({
            message: "Workspaces retrieved successfully",
            workspaces: result.Items || [],
            count: result.Items?.length || 0,
        });
    } catch (error) {
        console.error("Error retrieving workspaces:", error);
        return res.status(500).json({
            error: "Could not retrieve workspaces",
            details: error instanceof Error ? error.message : "Unknown error",
        });
    }
};

// Get workspace(s) by ID - supports single ID or array of IDs
export const getWorkspaceById = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId; // Set by auth middleware
        const { workspaceId } = req.body;

        if (!userId) {
            return res.status(401).json({ error: "Unauthorized - userId not found" });
        }

        if (!workspaceId) {
            return res.status(400).json({ error: "Workspace ID is required in request body" });
        }

        // Check if workspaceId is array or single value
        const workspaceIds = Array.isArray(workspaceId) ? workspaceId : [workspaceId];

        // If single ID, use GetCommand
        if (workspaceIds.length === 1) {
            const params = {
                TableName: WORKSPACE_TABLE,
                Key: { workspaceId: workspaceIds[0] },
            };

            const result = await dynamoDbClient.send(new GetCommand(params));

            if (!result.Item) {
                return res.status(404).json({ error: "Workspace not found" });
            }

            // Check if the user is a super admin of this workspace
            const superAdmins = result.Item.superAdmins || [];
            if (!superAdmins.includes(userId)) {
                return res.status(403).json({ error: "Forbidden - You don't have permission to access this workspace" });
            }

            return res.status(200).json({
                message: "Workspace retrieved successfully",
                workspaces: [result.Item],
                count: 1,
            });
        }

        // If multiple IDs, use BatchGetCommand
        const keys = workspaceIds.map(id => ({ workspaceId: id }));

        const params = {
            RequestItems: {
                [WORKSPACE_TABLE]: {
                    Keys: keys,
                },
            },
        };

        const result = await dynamoDbClient.send(new BatchGetCommand(params));
        const items = result.Responses?.[WORKSPACE_TABLE] || [];

        // Filter workspaces where user is a super admin
        const userWorkspaces = items.filter(item => {
            const superAdmins = item.superAdmins || [];
            return superAdmins.includes(userId);
        });

        if (userWorkspaces.length === 0) {
            return res.status(404).json({ error: "No workspaces found or you don't have permission to access them" });
        }

        return res.status(200).json({
            message: "Workspaces retrieved successfully",
            workspaces: userWorkspaces,
            count: userWorkspaces.length,
            requested: workspaceIds.length,
        });
    } catch (error) {
        console.error("Error retrieving workspace:", error);
        return res.status(500).json({
            error: "Could not retrieve workspace",
            details: error instanceof Error ? error.message : "Unknown error",
        });
    }
};
