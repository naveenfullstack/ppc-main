import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, BatchGetCommand } from "@aws-sdk/lib-dynamodb";
import { attachSignedUrls } from "../../shared/utils/s3";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE || "";
const USERS_TABLE = process.env.USERS_TABLE || "";

// Helper function to check if a string is a valid assetId (not a URL)
const isValidAssetId = (assetId: string | null | undefined): boolean => {
    if (!assetId || typeof assetId !== 'string') return false;
    // Check if it's a URL
    if (assetId.startsWith('http://') || assetId.startsWith('https://')) return false;
    return true;
};

// Get all workspaces (not filtered by user)
export const getUserWorkspaces = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId; // Set by auth middleware

        if (!userId) {
            return res.status(401).json({ error: "Unauthorized - userId not found" });
        }

        // Get user's workspaces array from users table
        const userParams = {
            TableName: USERS_TABLE,
            Key: { userId },
        };

        const userResult = await dynamoDbClient.send(new GetCommand(userParams));

        if (!userResult.Item) {
            return res.status(404).json({ error: "User not found" });
        }

        const userWorkspaceIds = userResult.Item.workspaces || [];

        if (userWorkspaceIds.length === 0) {
            return res.status(200).json({
                message: "No workspaces found for this user",
                workspaces: [],
                count: 0,
            });
        }

        // Fetch all workspaces that belong to this user
        const keys = userWorkspaceIds.map((id: string) => ({ workspaceId: id }));

        const params = {
            RequestItems: {
                [WORKSPACE_TABLE]: {
                    Keys: keys,
                },
            },
        };

        const result = await dynamoDbClient.send(new BatchGetCommand(params));
        const workspaces = result.Responses?.[WORKSPACE_TABLE] || [];

        // Add assetUrl to each workspace that has a valid assetId
        const workspacesWithAssets = await Promise.all(
            workspaces.map(async (workspace: any) => {
                if (isValidAssetId(workspace.assetId)) {
                    try {
                        const withUrl = await attachSignedUrls(
                            workspace,
                            'assetId',
                            'assetUrl',
                            7200
                        );
                        return withUrl;
                    } catch (error) {
                        console.error(`Failed to generate signed URL for workspace ${workspace.workspaceId}:`, error);
                        return { ...workspace, assetUrl: null };
                    }
                }
                return { ...workspace, assetUrl: null };
            })
        );

        // Enrich superAdmins with user data
        const enrichedWorkspaces = await Promise.all(
            workspacesWithAssets.map(async (workspace: any) => {
                const superAdminIds = workspace.superAdmins || [];

                if (superAdminIds.length === 0) {
                    return { ...workspace, superAdmins: [] };
                }

                // Fetch all super admin users
                const userKeys = superAdminIds.map((userId: string) => ({ userId }));
                const userParams = {
                    RequestItems: {
                        [USERS_TABLE]: {
                            Keys: userKeys,
                        },
                    },
                };

                const userResult = await dynamoDbClient.send(new BatchGetCommand(userParams));
                const users = userResult.Responses?.[USERS_TABLE] || [];

                // Map users to required fields
                const enrichedSuperAdmins = users.map((user: any) => ({
                    userId: user.userId,
                    firstName: user.firstName,
                    lastName: user.lastName,
                    email: user.email,
                    profileImage: user.profileImage,
                    createdAt: user.createdAt,
                }));

                return { ...workspace, superAdmins: enrichedSuperAdmins };
            })
        );

        return res.status(200).json({
            message: "Workspaces retrieved successfully",
            workspaces: enrichedWorkspaces,
            count: Array.isArray(enrichedWorkspaces) ? enrichedWorkspaces.length : 0,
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

        // Get user's workspaces array from users table
        const userParams = {
            TableName: USERS_TABLE,
            Key: { userId },
        };

        const userResult = await dynamoDbClient.send(new GetCommand(userParams));

        if (!userResult.Item) {
            return res.status(404).json({ error: "This not found" });
        }

        const userWorkspaceIds = userResult.Item.workspaces || [];

        // Check if workspaceId is array or single value
        const workspaceIds = Array.isArray(workspaceId) ? workspaceId : [workspaceId];

        // Filter requested workspaces to only those in user's workspaces array
        const validWorkspaceIds = workspaceIds.filter((id: string) => userWorkspaceIds.includes(id));

        if (validWorkspaceIds.length === 0) {
            return res.status(403).json({
                error: "Forbidden - You don't have access to the requested workspace(s)",
                requestedCount: workspaceIds.length,
                accessibleCount: 0
            });
        }

        // If single ID, use GetCommand
        if (validWorkspaceIds.length === 1) {
            const params = {
                TableName: WORKSPACE_TABLE,
                Key: { workspaceId: validWorkspaceIds[0] },
            };

            const result = await dynamoDbClient.send(new GetCommand(params));

            if (!result.Item) {
                return res.status(404).json({ error: "Workspace not found" });
            }

            // Add assetUrl to workspace if it has a valid assetId
            let workspaceWithAsset = result.Item;
            if (isValidAssetId(result.Item.assetId)) {
                try {
                    workspaceWithAsset = await attachSignedUrls(
                        result.Item,
                        'assetId',
                        'assetUrl',
                        7200
                    ) as any;
                } catch (error) {
                    console.error(`Failed to generate signed URL for workspace ${result.Item.workspaceId}:`, error);
                    workspaceWithAsset = { ...result.Item, assetUrl: null };
                }
            } else {
                workspaceWithAsset = { ...result.Item, assetUrl: null };
            }

            // Enrich superAdmins with user data
            const superAdminIds = (workspaceWithAsset as any).superAdmins || [];
            let enrichedSuperAdmins: any[] = [];

            if (superAdminIds.length > 0) {
                const userKeys = superAdminIds.map((userId: string) => ({ userId }));
                const userParams = {
                    RequestItems: {
                        [USERS_TABLE]: {
                            Keys: userKeys,
                        },
                    },
                };

                const userResult = await dynamoDbClient.send(new BatchGetCommand(userParams));
                const users = userResult.Responses?.[USERS_TABLE] || [];

                enrichedSuperAdmins = users.map((user: any) => ({
                    userId: user.userId,
                    firstName: user.firstName,
                    lastName: user.lastName,
                    email: user.email,
                    profileImage: user.profileImage,
                    createdAt: user.createdAt,
                }));
            }

            const enrichedWorkspace = {
                ...(workspaceWithAsset as any),
                superAdmins: enrichedSuperAdmins
            };

            return res.status(200).json({
                message: "Workspace retrieved successfully",
                workspaces: [enrichedWorkspace],
                count: 1,
            });
        }

        // If multiple IDs, use BatchGetCommand
        const keys = validWorkspaceIds.map((id: string) => ({ workspaceId: id }));

        const params = {
            RequestItems: {
                [WORKSPACE_TABLE]: {
                    Keys: keys,
                },
            },
        };

        const result = await dynamoDbClient.send(new BatchGetCommand(params));
        const workspaces = result.Responses?.[WORKSPACE_TABLE] || [];

        if (workspaces.length === 0) {
            return res.status(404).json({ error: "No workspaces found" });
        }

        // Add assetUrl to each workspace that has a valid assetId
        const workspacesWithAssets = await Promise.all(
            workspaces.map(async (workspace: any) => {
                if (isValidAssetId(workspace.assetId)) {
                    try {
                        const withUrl = await attachSignedUrls(
                            workspace,
                            'assetId',
                            'assetUrl',
                            7200
                        );
                        return withUrl;
                    } catch (error) {
                        console.error(`Failed to generate signed URL for workspace ${workspace.workspaceId}:`, error);
                        return { ...workspace, assetUrl: null };
                    }
                }
                return { ...workspace, assetUrl: null };
            })
        );

        // Enrich superAdmins with user data
        const enrichedWorkspaces = await Promise.all(
            (Array.isArray(workspacesWithAssets) ? workspacesWithAssets : [workspacesWithAssets]).map(async (workspace: any) => {
                const superAdminIds = workspace.superAdmins || [];

                if (superAdminIds.length === 0) {
                    return { ...workspace, superAdmins: [] };
                }

                // Fetch all super admin users
                const userKeys = superAdminIds.map((userId: string) => ({ userId }));
                const userParams = {
                    RequestItems: {
                        [USERS_TABLE]: {
                            Keys: userKeys,
                        },
                    },
                };

                const userResult = await dynamoDbClient.send(new BatchGetCommand(userParams));
                const users = userResult.Responses?.[USERS_TABLE] || [];

                // Map users to required fields
                const enrichedSuperAdmins = users.map((user: any) => ({
                    userId: user.userId,
                    firstName: user.firstName,
                    lastName: user.lastName,
                    email: user.email,
                    profileImage: user.profileImage,
                    createdAt: user.createdAt,
                }));

                return { ...workspace, superAdmins: enrichedSuperAdmins };
            })
        );

        return res.status(200).json({
            message: "Workspaces retrieved successfully",
            workspaces: enrichedWorkspaces,
            count: Array.isArray(enrichedWorkspaces) ? enrichedWorkspaces.length : 0,
            requested: workspaceIds.length,
            accessible: validWorkspaceIds.length,
        });
    } catch (error) {
        console.error("Error retrieving workspace:", error);
        return res.status(500).json({
            error: "Could not retrieve workspace",
            details: error instanceof Error ? error.message : "Unknown error",
        });
    }
};
