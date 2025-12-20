import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, BatchGetCommand } from "@aws-sdk/lib-dynamodb";
import { cache, cacheKeys } from "../../shared/utils/cache";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE || "";
const USERS_TABLE = process.env.USERS_TABLE || "";

// Get all workspaces (not filtered by user)
export const getUserWorkspaces = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId; // Set by auth middleware

        if (!userId) {
            return res.status(401).json({ error: "Unauthorized - userId not found" });
        }

        // Check cache first
        const cacheKey = cacheKeys.userWorkspaces(userId);
        const cached = cache.get(cacheKey);
        if (cached) {
            console.log(`Cache HIT: ${cacheKey}`);
            return res.status(200).json(cached);
        }
        console.log(`Cache MISS: ${cacheKey}`);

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

        // Collect all unique superAdmin IDs from all workspaces
        const allSuperAdminIds = new Set<string>();
        workspaces.forEach((workspace: any) => {
            const superAdminIds = workspace.superAdmins || [];
            superAdminIds.forEach((id: string) => allSuperAdminIds.add(id));
        });

        // Fetch ALL superAdmin users in a SINGLE batch call
        let superAdminUsersMap = new Map<string, any>();
        if (allSuperAdminIds.size > 0) {
            const userKeys = Array.from(allSuperAdminIds).map((userId: string) => ({ userId }));

            // DynamoDB BatchGet can handle up to 100 items, split if needed
            const batchSize = 100;
            for (let i = 0; i < userKeys.length; i += batchSize) {
                const batch = userKeys.slice(i, i + batchSize);
                const userParams = {
                    RequestItems: {
                        [USERS_TABLE]: {
                            Keys: batch,
                        },
                    },
                };

                const userResult = await dynamoDbClient.send(new BatchGetCommand(userParams));
                const users = userResult.Responses?.[USERS_TABLE] || [];

                // Build a map for quick lookup
                users.forEach((user: any) => {
                    superAdminUsersMap.set(user.userId, {
                        userId: user.userId,
                        firstName: user.firstName,
                        lastName: user.lastName,
                        email: user.email,
                        profileImage: user.profileImage,
                        assetId: user.assetId,
                        s3Url: user.s3Url || null,
                        createdAt: user.createdAt,
                    });
                });
            }
        }

        // Process workspaces: enrich superAdmins
        const enrichedWorkspaces = workspaces.map((workspace: any) => {
            const superAdminIds = workspace.superAdmins || [];
            const enrichedSuperAdmins = superAdminIds
                .map((id: string) => superAdminUsersMap.get(id))
                .filter((user: any) => user !== undefined);

            return {
                ...workspace,
                s3Url: workspace.s3Url || null,
                superAdmins: enrichedSuperAdmins
            };
        });

        const response = {
            message: "Workspaces retrieved successfully",
            workspaces: enrichedWorkspaces,
            count: enrichedWorkspaces.length,
        };

        // Cache the response
        cache.set(cacheKey, response);

        return res.status(200).json(response);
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

            // Enrich superAdmins with user data using batch
            const superAdminIds = result.Item.superAdmins || [];
            let superAdminUsersMap = new Map<string, any>();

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

                users.forEach((user: any) => {
                    superAdminUsersMap.set(user.userId, {
                        userId: user.userId,
                        firstName: user.firstName,
                        lastName: user.lastName,
                        email: user.email,
                        profileImage: user.profileImage,
                        assetId: user.assetId,
                        s3Url: user.s3Url || null,
                        createdAt: user.createdAt,
                    });
                });
            }

            const enrichedSuperAdmins = superAdminIds
                .map((id: string) => superAdminUsersMap.get(id))
                .filter((user: any) => user !== undefined);

            const enrichedWorkspace = {
                ...result.Item,
                s3Url: result.Item.s3Url || null,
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

        // Collect all unique superAdmin IDs from all workspaces
        const allSuperAdminIds = new Set<string>();
        workspaces.forEach((workspace: any) => {
            const superAdminIds = workspace.superAdmins || [];
            superAdminIds.forEach((id: string) => allSuperAdminIds.add(id));
        });

        // Fetch ALL superAdmin users in a SINGLE batch call
        let superAdminUsersMap = new Map<string, any>();
        if (allSuperAdminIds.size > 0) {
            const userKeys = Array.from(allSuperAdminIds).map((userId: string) => ({ userId }));

            // DynamoDB BatchGet can handle up to 100 items, split if needed
            const batchSize = 100;
            for (let i = 0; i < userKeys.length; i += batchSize) {
                const batch = userKeys.slice(i, i + batchSize);
                const userParams = {
                    RequestItems: {
                        [USERS_TABLE]: {
                            Keys: batch,
                        },
                    },
                };

                const userResult = await dynamoDbClient.send(new BatchGetCommand(userParams));
                const users = userResult.Responses?.[USERS_TABLE] || [];

                // Build a map for quick lookup
                users.forEach((user: any) => {
                    superAdminUsersMap.set(user.userId, {
                        userId: user.userId,
                        firstName: user.firstName,
                        lastName: user.lastName,
                        email: user.email,
                        profileImage: user.profileImage,
                        assetId: user.assetId,
                        s3Url: user.s3Url || null,
                        createdAt: user.createdAt,
                    });
                });
            }
        }

        // Process workspaces: enrich superAdmins
        const enrichedWorkspaces = workspaces.map((workspace: any) => {
            const superAdminIds = workspace.superAdmins || [];
            const enrichedSuperAdmins = superAdminIds
                .map((id: string) => superAdminUsersMap.get(id))
                .filter((user: any) => user !== undefined);

            return {
                ...workspace,
                s3Url: workspace.s3Url || null,
                superAdmins: enrichedSuperAdmins
            };
        });

        return res.status(200).json({
            message: "Workspaces retrieved successfully",
            workspaces: enrichedWorkspaces,
            count: enrichedWorkspaces.length,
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
