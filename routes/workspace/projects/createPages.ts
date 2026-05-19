import { Request, Response } from "express";
import { PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { v4 as uuidv4 } from "uuid";
import { Project, CreateProjectInput } from "../../../shared/types/projectTypes";
import { dynamoDbClient, PROJECTS_TABLE, validateWorkspace } from "./shared";

/**
 * Create a new project
 * POST /projects
 */
export const createProject = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).userId;

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized - userId not found" });
    }

    const { name, slug, workspaceId, billingId, planId, favicon, breakpoints, state, globalComponents, stages }: CreateProjectInput = req.body;

    // Validate required fields
    if (!name || !slug || !workspaceId) {
      return res.status(400).json({
        error: "Missing required fields",
        required: ["name", "slug", "workspaceId"],
      });
    }

    // Validate workspace exists
    const workspaceExists = await validateWorkspace(workspaceId);
    if (!workspaceExists) {
      return res.status(404).json({ error: "Workspace not found" });
    }

    // Check if slug is unique within the workspace
    try {
      const queryParams = {
        TableName: PROJECTS_TABLE,
        IndexName: "WorkspaceIdSlugIndex",
        KeyConditionExpression: "workspaceId = :workspaceId AND slug = :slug",
        ExpressionAttributeValues: {
          ":workspaceId": workspaceId,
          ":slug": slug,
        },
      };
      const queryResult = await dynamoDbClient.send(new QueryCommand(queryParams));
      if (queryResult.Items && queryResult.Items.length > 0) {
        return res.status(400).json({ error: "Project slug must be unique within the workspace" });
      }
    } catch (error) {
      console.error("Error checking slug uniqueness:", error);
    }

    const projectId = uuidv4();
    const now = new Date().toISOString();

    const defaultStages = [
      {
        id: uuidv4(),
        stageName: "dev",
        domain: "",
        envirementId: "",
        lastChange: now,
        pages: [
          {
            id: uuidv4(),
            path: "/",
            seo: {
              title: "",
              description: "",
              keywords: [],
              socialTitle: "",
              socialImage: "",
              socialDescription: ""
            },
            css: "",
            html: "",
            components: [],
            functions: [],
            variable: []
          }
        ]
      }
    ];

    const project: Project = {
      id: projectId,
      name,
      slug,
      workspaceId,
      billingId: billingId || "",
      planId: planId || "",
      favicon: favicon || "",
      breakpoints: breakpoints || [],
      state: state || [],
      globalComponents: globalComponents || [],
      stages: stages && stages.length > 0 ? stages : defaultStages,
      createdAt: now,
      updatedAt: now,
    };

    const params = {
      TableName: PROJECTS_TABLE,
      Item: project,
    };

    await dynamoDbClient.send(new PutCommand(params));

    return res.status(201).json({
      message: "Project created successfully",
      project,
    });
  } catch (error) {
    console.error("Error creating project:", error);
    return res.status(500).json({ error: "Failed to create project" });
  }
};
