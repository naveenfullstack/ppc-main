import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand } from "@aws-sdk/lib-dynamodb";

const JWT_SECRET = process.env.JWT_SECRET || "default-secret-key";
const USERS_TABLE = process.env.USERS_TABLE || "";
const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE || "";

const dynamoClient = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(dynamoClient);

interface JWTPayload {
  userId: string;
  email: string;
  iat?: number;
  exp?: number;
}

export const authenticateToken = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1]; // Bearer TOKEN

    if (!token) {
      res.status(401).json({
        error: "Access token required",
        message: "Please provide a valid Bearer token in the Authorization header"
      });
      return;
    }

    try {
      // Decode and verify token
      const decoded = jwt.verify(token, JWT_SECRET) as JWTPayload;

      // Verify user exists in database
      const getUserParams = {
        TableName: USERS_TABLE,
        Key: { userId: decoded.userId },
      };

      const userResult = await dynamoDbClient.send(new GetCommand(getUserParams));

      if (!userResult.Item) {
        res.status(403).json({
          error: "User not found",
          message: "The user associated with this token does not exist"
        });
        return;
      }

      // Check if user is blocked
      if (userResult.Item.isBlocked) {
        res.status(403).json({
          error: "Account blocked",
          message: "This account has been blocked. Please contact support."
        });
        return;
      }

      // Attach userId and email to request object
      (req as any).userId = decoded.userId;
      (req as any).email = decoded.email;
      (req as any).user = userResult.Item;

      next();
    } catch (err) {
      if (err instanceof jwt.TokenExpiredError) {
        res.status(403).json({
          error: "Token expired",
          message: "Your session has expired. Please login again.",
          expiredAt: err.expiredAt
        });
        return;
      } else if (err instanceof jwt.JsonWebTokenError) {
        res.status(403).json({
          error: "Invalid token",
          message: "The provided token is invalid or malformed"
        });
        return;
      } else {
        throw err;
      }
    }
  } catch (error) {
    res.status(500).json({
      error: "Internal server error",
      message: "An error occurred while authenticating the request"
    });
    return;
  }
};

export const validateWorkspaceAccess = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    // Get token from authorization header
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1]; // Bearer TOKEN

    if (!token) {
      res.status(401).json({
        error: "Access token required",
        message: "Please provide a valid Bearer token in the Authorization header"
      });
      return;
    }

    // Decode and verify token
    let decoded: JWTPayload;
    try {
      decoded = jwt.verify(token, JWT_SECRET) as JWTPayload;
    } catch (err) {
      if (err instanceof jwt.TokenExpiredError) {
        res.status(403).json({
          error: "Token expired",
          message: "Your session has expired. Please login again.",
          expiredAt: err.expiredAt
        });
        return;
      } else if (err instanceof jwt.JsonWebTokenError) {
        res.status(403).json({
          error: "Invalid token",
          message: "The provided token is invalid or malformed"
        });
        return;
      } else {
        throw err;
      }
    }

    const userId = decoded.userId;

    // Get workspaceId from params or body
    const workspaceId = req.params.workspaceId || req.body.workspaceId;

    if (!workspaceId) {
      res.status(400).json({
        error: "Workspace ID required",
        message: "Please provide a workspaceId"
      });
      return;
    }

    // Get workspace from database
    const workspaceResult = await dynamoDbClient.send(new GetCommand({
      TableName: WORKSPACE_TABLE,
      Key: { workspaceId },
    }));

    if (!workspaceResult.Item) {
      res.status(404).json({
        error: "Workspace not found",
        message: "The specified workspace does not exist"
      });
      return;
    }

    const workspace = workspaceResult.Item;

    // Check if user is a super admin of this workspace
    const superAdmins = workspace.superAdmins || [];
    const isSuperAdmin = superAdmins.includes(userId);

    if (!isSuperAdmin) {
      res.status(403).json({
        error: "Access denied",
        message: "You do not have access to this workspace"
      });
      return;
    }

    // Attach userId, email, and workspace to request
    (req as any).userId = userId;
    (req as any).email = decoded.email;
    (req as any).workspace = workspace;

    next();
  } catch (error) {
    res.status(500).json({
      error: "Internal server error",
      message: "An error occurred while validating workspace access"
    });
    return;
  }
};

