import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "default-secret-key";

interface JWTPayload {
  userId: string;
  email: string;
}

export const authenticateToken = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  try {
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1]; // Bearer TOKEN

    if (!token) {
      res.status(401).json({ error: "Access token required" });
      return;
    }

    try {
      const decoded = jwt.verify(token, JWT_SECRET) as JWTPayload;
      
      // Attach userId to request object
      (req as any).userId = decoded.userId;
      (req as any).email = decoded.email;
      
      next();
    } catch (err) {
      res.status(403).json({ error: "Invalid or expired token" });
      return;
    }
  } catch (error) {
    console.error("Error in authenticateToken:", error);
    res.status(500).json({ error: "Internal server error" });
    return;
  }
};
