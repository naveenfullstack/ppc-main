import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { UpdatePasswordInput } from "../../shared/types/passwordTypes";
import { encryptPassword } from "../../shared/utils/encryption";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const PASSWORDS_TABLE = process.env.PASSWORDS_TABLE || "";
const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE || "";

export const updatePassword = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId; // Set by auth middleware
        const { passwordId } = req.params;
        const input: UpdatePasswordInput = req.body;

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

        const existingPassword = result.Item;

        // Validate workspace access
        const workspaceParams = {
            TableName: WORKSPACE_TABLE,
            Key: { workspaceId: existingPassword.workspaceId },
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
                message: "You do not have permission to update this password",
            });
        }

        // Build update expression
        const updateExpressions: string[] = [];
        const expressionAttributeNames: Record<string, string> = {};
        const expressionAttributeValues: Record<string, any> = {};

        if (input.name !== undefined) {
            updateExpressions.push("#name = :name");
            expressionAttributeNames["#name"] = "name";
            expressionAttributeValues[":name"] = input.name;
        }

        if (input.username !== undefined) {
            updateExpressions.push("#username = :username");
            expressionAttributeNames["#username"] = "username";
            expressionAttributeValues[":username"] = input.username;
        }

        if (input.url !== undefined) {
            updateExpressions.push("#url = :url");
            expressionAttributeNames["#url"] = "url";
            expressionAttributeValues[":url"] = input.url;
        }

        if (input.password !== undefined) {
            const encryptedPassword = encryptPassword(input.password);
            updateExpressions.push("#password = :password");
            expressionAttributeNames["#password"] = "password";
            expressionAttributeValues[":password"] = encryptedPassword;
        }

        if (input.backupCodes !== undefined) {
            updateExpressions.push("#backupCodes = :backupCodes");
            expressionAttributeNames["#backupCodes"] = "backupCodes";
            expressionAttributeValues[":backupCodes"] = input.backupCodes;
        }

        if (input.googleAuth !== undefined) {
            updateExpressions.push("#googleAuth = :googleAuth");
            expressionAttributeNames["#googleAuth"] = "googleAuth";
            expressionAttributeValues[":googleAuth"] = input.googleAuth;
        }

        if (input.email !== undefined) {
            updateExpressions.push("#email = :email");
            expressionAttributeNames["#email"] = "email";
            expressionAttributeValues[":email"] = input.email;
        }

        if (input.notes !== undefined) {
            updateExpressions.push("#notes = :notes");
            expressionAttributeNames["#notes"] = "notes";
            expressionAttributeValues[":notes"] = input.notes;
        }

        if (input.tags !== undefined) {
            updateExpressions.push("#tags = :tags");
            expressionAttributeNames["#tags"] = "tags";
            expressionAttributeValues[":tags"] = input.tags;
        }

        // Always update updatedAt
        updateExpressions.push("#updatedAt = :updatedAt");
        expressionAttributeNames["#updatedAt"] = "updatedAt";
        expressionAttributeValues[":updatedAt"] = new Date().toISOString();

        if (updateExpressions.length === 1) {
            // Only updatedAt was set, meaning no actual fields to update
            return res.status(400).json({
                error: "No fields to update",
                message: "Please provide at least one field to update",
            });
        }

        // Update password in DynamoDB
        const updateParams = {
            TableName: PASSWORDS_TABLE,
            Key: { passwordId },
            UpdateExpression: `SET ${updateExpressions.join(", ")}`,
            ExpressionAttributeNames: expressionAttributeNames,
            ExpressionAttributeValues: expressionAttributeValues,
            ReturnValues: "ALL_NEW" as const,
        };

        const updateResult = await dynamoDbClient.send(new UpdateCommand(updateParams));

        // Return updated password without the encrypted password field
        const updatedPassword = updateResult.Attributes;
        if (updatedPassword) {
            const { password, ...passwordResponse } = updatedPassword;
            return res.status(200).json({
                message: "Password updated successfully",
                password: passwordResponse,
            });
        }

        return res.status(200).json({
            message: "Password updated successfully",
        });
    } catch (error) {
        console.error("Error updating password:", error);
        return res.status(500).json({
            error: "Internal server error",
            message: "Failed to update password",
        });
    }
};
