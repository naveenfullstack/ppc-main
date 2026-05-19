import { Request, Response } from "express";
import { GetCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { dynamoDbClient, PROJECTS_TABLE } from "./shared";

/**
 * Get a project by ID
 * GET /projects/:id
 */
export const getProject = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({ error: "Project ID is required" });
    }

    const params = {
      TableName: PROJECTS_TABLE,
      Key: { id },
    };

    const result = await dynamoDbClient.send(new GetCommand(params));

    if (!result.Item) {
      return res.status(404).json({ error: "Project not found" });
    }

    return res.status(200).json(result.Item);
  } catch (error) {
    console.error("Error fetching project:", error);
    return res.status(500).json({ error: "Failed to fetch project" });
  }
};

/**
 * Get all projects for a workspace
 * GET /projects/workspace/:workspaceId
 */
export const getProjectsByWorkspace = async (req: Request, res: Response) => {
  try {
    const { workspaceId } = req.params;

    if (!workspaceId) {
      return res.status(400).json({ error: "Workspace ID is required" });
    }

    const params = {
      TableName: PROJECTS_TABLE,
      IndexName: "WorkspaceIdIndex",
      KeyConditionExpression: "workspaceId = :workspaceId",
      ExpressionAttributeValues: {
        ":workspaceId": workspaceId,
      },
      ProjectionExpression: "id, createdAt, slug, #name, favicon, updatedAt, stages",
      ExpressionAttributeNames: {
        "#name": "name"
      }
    };

    const result = await dynamoDbClient.send(new QueryCommand(params));

    // Map stages to only include specific fields
    const projects = (result.Items || []).map(project => ({
      ...project,
      stages: (project.stages || []).map((stage: any) => ({
        id: stage.id,
        stageName: stage.stageName,
        domain: stage.domain,
        envirementId: stage.envirementId,
        pages: (stage.pages || []).map((page: any) => ({
          id: page.id,
          path: page.path
        }))
      }))
    }));

    return res.status(200).json({
      projects,
      count: projects.length,
    });
  } catch (error) {
    console.error("Error fetching projects:", error);
    return res.status(500).json({
      error: "Failed to fetch projects",
      details: error instanceof Error ? error.message : String(error)
    });
  }
};
