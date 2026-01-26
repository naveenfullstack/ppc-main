import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, GetCommand } from "@aws-sdk/lib-dynamodb";
import { v4 as uuidv4 } from "uuid";
import { CreatePasswordInput, Password } from "../../shared/types/passwordTypes";
import { encryptPassword } from "../../shared/utils/encryption";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const PASSWORDS_TABLE = process.env.PASSWORDS_TABLE || "";
const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE || "";

export const createPassword = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId; // Set by auth middleware
        const input: CreatePasswordInput = req.body;

        // Validate required fields
        if (!input.workspaceId || !input.name || !input.password) {
            return res.status(400).json({
                error: "Missing required fields",
                message: "workspaceId, name, and password are required",
            });
        }

        // Validate that at least username or email is provided
        if (!input.username && !input.email) {
            return res.status(400).json({
                error: "Missing required fields",
                message: "At least one of username or email must be provided",
            });
        }

        // Validate workspaceId exists
        const workspaceParams = {
            TableName: WORKSPACE_TABLE,
            Key: { workspaceId: input.workspaceId },
        };

        const workspaceResult = await dynamoDbClient.send(new GetCommand(workspaceParams));

        if (!workspaceResult.Item) {
            return res.status(404).json({
                error: "Workspace not found",
                message: "The specified workspaceId does not exist",
            });
        }

        // Check if user has access to this workspace
        const workspace = workspaceResult.Item;
        if (!workspace.superAdmins || !workspace.superAdmins.includes(userId)) {
            return res.status(403).json({
                error: "Access denied",
                message: "You do not have permission to add passwords to this workspace",
            });
        }

        // Encrypt the password
        const encryptedPassword = encryptPassword(input.password);

        // Create password entry
        const passwordId = uuidv4();
        const timestamp = new Date().toISOString();

        const password: Password = {
            passwordId,
            workspaceId: input.workspaceId,
            name: input.name,
            username: input.username || "",
            url: input.url || "",
            password: encryptedPassword,
            backupCodes: input.backupCodes || [],
            googleAuth: input.googleAuth || false,
            email: input.email || "",
            notes: input.notes || "",
            tags: input.tags || [],
            createdAt: timestamp,
            updatedAt: timestamp,
        };

        // Save to DynamoDB
        const params = {
            TableName: PASSWORDS_TABLE,
            Item: password,
        };

        await dynamoDbClient.send(new PutCommand(params));

        // Return password without the encrypted password field
        const { password: _, ...passwordResponse } = password;

        return res.status(201).json({
            message: "Password created successfully",
            password: passwordResponse,
        });
    } catch (error) {
        console.error("Error creating password:", error);
        return res.status(500).json({
            error: "Internal server error",
            message: "Failed to create password",
        });
    }
};
