import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { v4 as uuidv4 } from "uuid";
import { CreateWorkspaceInput, Workspace } from "../../shared/types/workspaceTypes";
import { invalidateWorkspaceCache } from "../../shared/utils/cache";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE || "";
const USERS_TABLE = process.env.USERS_TABLE || "";

export const createWorkspace = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).userId; // Set by auth middleware

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized - userId not found" });
    }

    const {
      assetId,
      companyName,
      billingDate,
      billingID,
      planID,
      s3Url,
    }: CreateWorkspaceInput = req.body;

    // Validate required fields
    if (!companyName || !billingID || !planID || !s3Url) {
      return res.status(400).json({
        error: "Missing required fields",
        required: ["companyName", "billingID", "planID", "s3Url"]
      });
    }

    const workspaceId = uuidv4();
    const timestamp = new Date().toISOString();

    // Auto-generate billingDate from current date if not provided (format: YYYY-MM-DD)
    const autoBillingDate = billingDate || new Date().toISOString().split('T')[0];

    const workspace: Workspace = {
      workspaceId,
      superAdmins: [userId], // Add creating user as default super admin
      assetId: assetId || "",
      companyName,
      billingDate: autoBillingDate,
      billingID,
      planID,
      s3Url,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    const params = {
      TableName: WORKSPACE_TABLE,
      Item: workspace,
    };

    await dynamoDbClient.send(new PutCommand(params));

    // Update user's workspaces array - add workspace ID to user
    try {
      // Get current user to check if workspaces exist
      const getUserParams = {
        TableName: USERS_TABLE,
        Key: { userId },
      };

      const userResult = await dynamoDbClient.send(new GetCommand(getUserParams));

      if (userResult.Item) {
        const currentWorkspaces = userResult.Item.workspaces || [];

        // Add new workspace ID to existing array
        const updatedWorkspaces = [...currentWorkspaces, workspaceId];

        const updateUserParams = {
          TableName: USERS_TABLE,
          Key: { userId },
          UpdateExpression: "SET workspaces = :workspaces, lastUpdated = :lastUpdated",
          ExpressionAttributeValues: {
            ":workspaces": updatedWorkspaces,
            ":lastUpdated": timestamp,
          },
        };

        console.log("Updating user with:", { userId, newWorkspaceId: workspaceId, totalWorkspaces: updatedWorkspaces.length });

        await dynamoDbClient.send(new UpdateCommand(updateUserParams));
        console.log(`Successfully added workspace ${workspaceId} to user ${userId}`);
      } else {
        console.error(`User ${userId} not found in database - Cannot add workspace to user`);
      }
    } catch (userUpdateError) {
      console.error("Error updating user workspaces:", userUpdateError);
      // Don't fail the request if user update fails, workspace is already created
    }
    // Invalidate cache after workspace creation
    invalidateWorkspaceCache(workspaceId, [userId]);
    return res.status(201).json({
      message: "Workspace created successfully",
      workspace,
    });
  } catch (error) {
    console.error("Error creating workspace:", error);
    return res.status(500).json({
      error: "Could not create workspace",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
};
