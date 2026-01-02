import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand } from "@aws-sdk/lib-dynamodb";

const JWT_SECRET = process.env.JWT_SECRET || "default-secret-key";
const USERS_TABLE = process.env.USERS_TABLE || "";
const ADMIN_USERS_TABLE = process.env.ADMIN_USERS_TABLE || "";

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

            // Check both tables
            const getUserParams = {
                TableName: USERS_TABLE,
                Key: { userId: decoded.userId },
            };

            const getAdminParams = {
                TableName: ADMIN_USERS_TABLE,
                Key: { userId: decoded.userId },
            };

            const [userResult, adminResult] = await Promise.all([
                dynamoDbClient.send(new GetCommand(getUserParams)),
                dynamoDbClient.send(new GetCommand(getAdminParams))
            ]);

            // Check if user exists in at least one table
            if (!userResult.Item && !adminResult.Item) {
                res.status(403).json({
                    error: "User not found",
                    message: "The user associated with this token does not exist"
                });
                return;
            }

            // Check if user is blocked in users table (if exists)
            if (userResult.Item && userResult.Item.isBlocked) {
                res.status(403).json({
                    error: "Account blocked",
                    message: "This account has been blocked. Please contact support."
                });
                return;
            }

            // Check if admin user is blocked in admin table (if exists)
            if (adminResult.Item && adminResult.Item.isBlocked) {
                res.status(403).json({
                    error: "Admin account blocked",
                    message: "This admin account has been blocked. Please contact support."
                });
                return;
            }

            // Attach userId, email, user and admin info to request object
            (req as any).userId = decoded.userId;
            (req as any).email = decoded.email;
            (req as any).user = userResult.Item;
            (req as any).adminUser = adminResult.Item;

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
