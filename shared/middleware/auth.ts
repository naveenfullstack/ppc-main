import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand } from "@aws-sdk/lib-dynamodb";

const JWT_SECRET = process.env.JWT_SECRET || "default-secret-key";
const USERS_TABLE = process.env.USERS_TABLE || "";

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
      
      console.log("Token decoded:", { 
        userId: decoded.userId, 
        email: decoded.email,
        issuedAt: decoded.iat ? new Date(decoded.iat * 1000).toISOString() : 'N/A',
        expiresAt: decoded.exp ? new Date(decoded.exp * 1000).toISOString() : 'N/A'
      });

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
    console.error("Error in authenticateToken:", error);
    res.status(500).json({ 
      error: "Internal server error",
      message: "An error occurred while authenticating the request"
    });
    return;
  }
};
