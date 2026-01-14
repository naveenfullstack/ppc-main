import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, DeleteCommand, ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";


const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE || "";
const USERS_TABLE = process.env.USERS_TABLE || "";
const SUBSCRIPTIONS_TABLE = process.env.SUBSCRIPTIONS_TABLE || "";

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
        }

        // Get subscriptionId before deleting workspace
        const subscriptionId = existingWorkspace.Item.subscriptionId;

        // Delete the workspace
        const deleteParams = {
            TableName: WORKSPACE_TABLE,
            Key: { workspaceId: id },
        };

        await dynamoDbClient.send(new DeleteCommand(deleteParams));
        console.log(`Successfully deleted workspace ${id}`);

        // Delete associated subscription if it exists
        if (subscriptionId) {
            try {
                const deleteSubscriptionParams = {
                    TableName: SUBSCRIPTIONS_TABLE,
                    Key: { fileId: subscriptionId },
                };

                await dynamoDbClient.send(new DeleteCommand(deleteSubscriptionParams));
                console.log(`Successfully deleted subscription ${subscriptionId} for workspace ${id}`);
            } catch (subscriptionError) {
                console.error("Error deleting subscription:", subscriptionError);
                // Don't fail the request if subscription deletion fails, workspace is already deleted
            }
        }

        // Remove workspace ID from all users' workspaces arrays
        try {
            // Get all users who have this workspace in their workspaces array
            const scanParams = {
                TableName: USERS_TABLE,
                FilterExpression: "contains(workspaces, :workspaceId)",
                ExpressionAttributeValues: {
                    ":workspaceId": id,
                },
            };

            const usersResult = await dynamoDbClient.send(new ScanCommand(scanParams));
            const usersWithWorkspace = usersResult.Items || [];

            // Update each user to remove the workspace ID
            for (const user of usersWithWorkspace) {
                const currentWorkspaces = user.workspaces || [];
                const updatedWorkspaces = currentWorkspaces.filter((wId: string) => wId !== id);

                const updateUserParams = {
                    TableName: USERS_TABLE,
                    Key: { userId: user.userId },
                    UpdateExpression: "SET workspaces = :workspaces, lastUpdated = :lastUpdated",
                    ExpressionAttributeValues: {
                        ":workspaces": updatedWorkspaces,
                        ":lastUpdated": new Date().toISOString(),
                    },
                };

                await dynamoDbClient.send(new UpdateCommand(updateUserParams));
                console.log(`Removed workspace ${id} from user ${user.userId}`);
            }
        } catch (userUpdateError) {
            console.error("Error removing workspace from users:", userUpdateError);
            // Don't fail the request if user update fails, workspace is already deleted
        }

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
