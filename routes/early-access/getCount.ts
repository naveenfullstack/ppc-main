import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, ScanCommand } from "@aws-sdk/lib-dynamodb";

const client = new DynamoDBClient({ region: process.env.REGION });
const docClient = DynamoDBDocumentClient.from(client);

const EARLY_ACCESS_TABLE = process.env.EARLY_ACCESS_TABLE;

export const getCount = async (_req: Request, res: Response) => {
  try {
    const params = {
      TableName: EARLY_ACCESS_TABLE,
      Select: "COUNT" as const
    };

    const result = await docClient.send(new ScanCommand(params));
    const count = result.Count || 0;

    return res.status(200).json({
      count,
      message: `Total records: ${count}`
    });
  } catch (error) {
    console.error("Error getting count:", error);
    return res.status(500).json({
      error: "Internal server error",
      message: "Failed to retrieve record count"
    });
  }
};
