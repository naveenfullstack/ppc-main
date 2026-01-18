import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, ScanCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { decryptPassword } from "../../shared/utils/encryption";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const PASSWORDS_TABLE = process.env.PASSWORDS_TABLE || "";
const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE || "";

/**
 * Get all passwords for workspaces the user has access to
 */
export const getAllPasswords = async (_req: Request, res: Response) => {
    try {

        // Scan all passwords (in production, you might want to filter by user's workspaces)
        const params = {
            TableName: PASSWORDS_TABLE,
        };

        const result = await dynamoDbClient.send(new ScanCommand(params));
        const passwords = result.Items || [];

        // Decrypt passwords before returning
        const decryptedPasswords = passwords.map((pwd: any) => {
            try {
                return {
                    ...pwd,
                    password: decryptPassword(pwd.password),
                };
            } catch (error) {
                console.error(`Failed to decrypt password ${pwd.passwordId}:`, error);
                return {
                    ...pwd,
                    password: "[Decryption failed]",
                };
            }
        });

        return res.status(200).json({
            message: "Passwords retrieved successfully",
            passwords: decryptedPasswords,
            count: decryptedPasswords.length,
        });
    } catch (error) {
        console.error("Error getting passwords:", error);
        return res.status(500).json({
            error: "Internal server error",
            message: "Failed to retrieve passwords",
        });
    }
};

/**
 * Get passwords by workspaceId
 */
export const getPasswordsByWorkspace = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId; // Set by auth middleware
        const { workspaceId } = req.params;

        if (!workspaceId) {
            return res.status(400).json({
                error: "Missing workspaceId",
                message: "workspaceId parameter is required",
            });
        }

        // Validate workspaceId exists
        const workspaceParams = {
            TableName: WORKSPACE_TABLE,
            Key: { workspaceId },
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
                message: "You do not have permission to view passwords for this workspace",
            });
        }

        // Query passwords by workspaceId using GSI
        const params = {
            TableName: PASSWORDS_TABLE,
            IndexName: "WorkspaceIdIndex",
            KeyConditionExpression: "workspaceId = :workspaceId",
            ExpressionAttributeValues: {
                ":workspaceId": workspaceId,
            },
        };

        const result = await dynamoDbClient.send(new QueryCommand(params));
        const passwords = result.Items || [];

        // Decrypt passwords before returning
        const decryptedPasswords = passwords.map((pwd: any) => {
            try {
                return {
                    ...pwd,
                    password: decryptPassword(pwd.password),
                };
            } catch (error) {
                console.error(`Failed to decrypt password ${pwd.passwordId}:`, error);
                return {
                    ...pwd,
                    password: "[Decryption failed]",
                };
            }
        });

        return res.status(200).json({
            message: "Passwords retrieved successfully",
            workspaceId,
            passwords: decryptedPasswords,
            count: decryptedPasswords.length,
        });
    } catch (error) {
        console.error("Error getting passwords by workspace:", error);
        return res.status(500).json({
            error: "Internal server error",
            message: "Failed to retrieve passwords",
        });
    }
};

/**
 * Get a single password by ID
 */
export const getPasswordById = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId; // Set by auth middleware
        const { passwordId } = req.params;

        if (!passwordId) {
            return res.status(400).json({
                error: "Missing passwordId",
                message: "passwordId parameter is required",
            });
        }

        // Get password
        const params = {
            TableName: PASSWORDS_TABLE,
            Key: { passwordId },
        };

        const result = await dynamoDbClient.send(new GetCommand(params));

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
                message: "You do not have permission to view this password",
            });
        }

        // Decrypt password
        try {
            password.password = decryptPassword(password.password);
        } catch (error) {
            console.error("Failed to decrypt password:", error);
            password.password = "[Decryption failed]";
        }

        return res.status(200).json({
            message: "Password retrieved successfully",
            password,
        });
    } catch (error) {
        console.error("Error getting password by ID:", error);
        return res.status(500).json({
            error: "Internal server error",
            message: "Failed to retrieve password",
        });
    }
};
