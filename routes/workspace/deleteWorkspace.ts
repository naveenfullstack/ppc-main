import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, DeleteCommand } from "@aws-sdk/lib-dynamodb";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE || "";

export const deleteWorkspace = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId; // Set by auth middleware
        const { id } = req.params;

        if (!userId) {
            return res.status(401).json({ error: "Unauthorized - userId not found" });
        }

        if (!id) {
            return res.status(400).json({ error: "Workspace ID is required" });
        }

        // Check if workspace exists and belongs to the user
        const getParams = {
            TableName: WORKSPACE_TABLE,
            Key: { workspaceId: id },
        };

        const existingWorkspace = await dynamoDbClient.send(new GetCommand(getParams));

    if (!existingWorkspace.Item) {
      return res.status(404).json({ error: "Workspace not found" });
    }

    // Check if user is a super admin of this workspace
    const superAdmins = existingWorkspace.Item.superAdmins || [];
    if (!superAdmins.includes(userId)) {
      return res.status(403).json({ error: "Forbidden - You don't have permission to delete this workspace" });
    }        // Delete the workspace
        const deleteParams = {
            TableName: WORKSPACE_TABLE,
            Key: { workspaceId: id },
        };

        await dynamoDbClient.send(new DeleteCommand(deleteParams));

        return res.status(200).json({
            message: "Workspace deleted successfully",
            workspaceId: id,
        });
    } catch (error) {
        console.error("Error deleting workspace:", error);
        return res.status(500).json({
            error: "Could not delete workspace",
            details: error instanceof Error ? error.message : "Unknown error",
        });
    }
};
