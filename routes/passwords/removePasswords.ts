import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, DeleteCommand } from "@aws-sdk/lib-dynamodb";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const PASSWORDS_TABLE = process.env.PASSWORDS_TABLE || "";
const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE || "";

export const removePassword = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId; // Set by auth middleware
        const { passwordId } = req.params;

        if (!passwordId) {
            return res.status(400).json({
                error: "Missing passwordId",
                message: "passwordId parameter is required",
            });
        }

        // Get existing password
        const getParams = {
            TableName: PASSWORDS_TABLE,
            Key: { passwordId },
        };

        const result = await dynamoDbClient.send(new GetCommand(getParams));

        if (!result.Item) {
            return res.status(404).json({
                error: "Password not found",
                message: "The specified password does not exist",
            });
        }

        const password = result.Item;

        // Validate workspace access
        const workspaceParams = {
            TableName: WORKSPACE_TABLE,
            Key: { workspaceId: password.workspaceId },
        };

        const workspaceResult = await dynamoDbClient.send(new GetCommand(workspaceParams));

        if (!workspaceResult.Item) {
            return res.status(404).json({
                error: "Workspace not found",
                message: "The associated workspace does not exist",
            });
        }

        const workspace = workspaceResult.Item;
        if (!workspace.superAdmins || !workspace.superAdmins.includes(userId)) {
            return res.status(403).json({
                error: "Access denied",
                message: "You do not have permission to delete this password",
            });
        }

        // Delete password from DynamoDB
        const deleteParams = {
            TableName: PASSWORDS_TABLE,
            Key: { passwordId },
        };

        await dynamoDbClient.send(new DeleteCommand(deleteParams));

        return res.status(200).json({
            message: "Password deleted successfully",
            passwordId,
        });
    } catch (error) {
        console.error("Error deleting password:", error);
        return res.status(500).json({
            error: "Internal server error",
            message: "Failed to delete password",
        });
    }
};
