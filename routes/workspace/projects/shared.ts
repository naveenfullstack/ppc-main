import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand } from "@aws-sdk/lib-dynamodb";

const client = new DynamoDBClient({});
export const dynamoDbClient = DynamoDBDocumentClient.from(client);

export const PROJECTS_TABLE = process.env.PROJECTS_TABLE || "projects";
export const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE || "workspace";

/**
 * Validate if workspace exists
 */
export const validateWorkspace = async (workspaceId: string): Promise<boolean> => {
  try {
    const params = {
      TableName: WORKSPACE_TABLE,
      Key: { workspaceId },
    };
    const result = await dynamoDbClient.send(new GetCommand(params));
    return !!result.Item;
  } catch (error) {
    console.error("Error validating workspace:", error);
    return false;
  }
};
