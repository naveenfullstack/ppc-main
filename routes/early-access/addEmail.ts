import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";
import { v4 as uuidv4 } from "uuid";

const client = new DynamoDBClient({ region: process.env.REGION });
const docClient = DynamoDBDocumentClient.from(client);

const EARLY_ACCESS_TABLE = process.env.EARLY_ACCESS_TABLE;

export const addEmail = async (req: Request, res: Response) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        error: "Email is required",
        message: "Please provide an email address"
      });
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({
        error: "Invalid email format",
        message: "Please provide a valid email address"
      });
    }

    // Check if email already exists
    const scanParams = {
      TableName: EARLY_ACCESS_TABLE,
      FilterExpression: "email = :email",
      ExpressionAttributeValues: {
        ":email": email
      }
    };

    const scanResult = await docClient.send(new ScanCommand(scanParams));
    
    if (scanResult.Items && scanResult.Items.length > 0) {
      return res.status(409).json({
        error: "Email already exists",
        message: "This email is already registered for early access"
      });
    }

    const accessId = uuidv4();
    const timestamp = new Date().toISOString();

    const params = {
      TableName: EARLY_ACCESS_TABLE,
      Item: {
        accessId,
        email,
        createdAt: timestamp
      }
    };

    await docClient.send(new PutCommand(params));

    return res.status(201).json({
      message: "Email added successfully",
      data: {
        accessId,
        email,
        createdAt: timestamp
      }
    });
  } catch (error) {
    console.error("Error adding email:", error);
    return res.status(500).json({
      error: "Internal server error",
      message: "Failed to add email to early access list"
    });
  }
};
