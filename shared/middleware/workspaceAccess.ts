import { Request, Response, NextFunction } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand } from "@aws-sdk/lib-dynamodb";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE || "";

/**
 * Middleware to validate workspace access
 * Checks if the authenticated user is a superAdmin of the workspace
 */
export const validateWorkspaceAccess = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = (req as any).userId; // Set by authenticateToken middleware
    const { workspaceId } = req.params;

    if (!workspaceId) {
      res.status(400).json({
        error: "Missing workspaceId",
        message: "workspaceId parameter is required",
      });
      return;
    }

    if (!userId) {
      res.status(401).json({
        error: "Unauthorized",
        message: "User not authenticated",
      });
      return;
    }

    // Get workspace from database
    const params = {
      TableName: WORKSPACE_TABLE,
      Key: { workspaceId },
    };

    const result = await dynamoDbClient.send(new GetCommand(params));

    if (!result.Item) {
      res.status(404).json({
        error: "Workspace not found",
        message: "The specified workspace does not exist",
      });
      return;
    }

    const workspace = result.Item;

    // Check if user is in superAdmins array
    if (!workspace.superAdmins || !Array.isArray(workspace.superAdmins)) {
      res.status(403).json({
        error: "Access denied",
        message: "Workspace has no administrators configured",
      });
      return;
    }

    // Check if userId exists in superAdmins array
    const isSuperAdmin = workspace.superAdmins.includes(userId);

    if (!isSuperAdmin) {
      res.status(403).json({
        error: "Access denied",
        message: "You do not have permission to access this workspace",
      });
      return;
    }

    // Attach workspace to request for downstream handlers
    (req as any).workspace = workspace;

    next();
  } catch (error) {
    console.error("Error validating workspace access:", error);
    res.status(500).json({
      error: "Internal server error",
      message: "Failed to validate workspace access",
    });
    return;
  }
};
