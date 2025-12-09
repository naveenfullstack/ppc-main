import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, BatchGetCommand } from "@aws-sdk/lib-dynamodb";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE || "";

export const getWorkspacesByIds = async (workspaceIds: string[]) => {
  if (!workspaceIds || workspaceIds.length === 0) {
    return [];
  }

  try {
    // DynamoDB BatchGet has a limit of 100 items
    const chunks = [];
    for (let i = 0; i < workspaceIds.length; i += 100) {
      chunks.push(workspaceIds.slice(i, i + 100));
    }

    const allWorkspaces = [];

    for (const chunk of chunks) {
      const keys = chunk.map(workspaceId => ({ workspaceId }));
      
      const params = {
        RequestItems: {
          [WORKSPACE_TABLE]: {
            Keys: keys,
          },
        },
      };

      const result = await dynamoDbClient.send(new BatchGetCommand(params));
      const items = result.Responses?.[WORKSPACE_TABLE] || [];
      allWorkspaces.push(...items);
    }

    return allWorkspaces;
  } catch (error) {
    console.error("Error fetching workspaces:", error);
    return [];
  }
};
