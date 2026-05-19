import { Request, Response } from "express";
import { GetCommand, DeleteCommand } from "@aws-sdk/lib-dynamodb";
import { dynamoDbClient, PROJECTS_TABLE } from "./shared";

/**
 * Delete a project
 * DELETE /projects/:id
 */
export const deleteProject = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = (req as any).userId;

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized - userId not found" });
    }

    if (!id) {
      return res.status(400).json({ error: "Project ID is required" });
    }

    // Check if project exists
    const getParams = {
      TableName: PROJECTS_TABLE,
      Key: { id },
    };

    const getResult = await dynamoDbClient.send(new GetCommand(getParams));
    if (!getResult.Item) {
      return res.status(404).json({ error: "Project not found" });
    }

    const deleteParams = {
      TableName: PROJECTS_TABLE,
      Key: { id },
    };

    await dynamoDbClient.send(new DeleteCommand(deleteParams));

    return res.status(200).json({ message: "Project deleted successfully" });
  } catch (error) {
    console.error("Error deleting project:", error);
    return res.status(500).json({ error: "Failed to delete project" });
  }
};
