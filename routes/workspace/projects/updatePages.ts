import { Request, Response } from "express";
import { GetCommand, UpdateCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { Project, UpdateProjectInput } from "../../../shared/types/projectTypes";
import { dynamoDbClient, PROJECTS_TABLE } from "./shared";

/**
 * Update a project
 * PUT /projects/:id
 */
export const updateProject = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = (req as any).userId;

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized - userId not found" });
    }

    if (!id) {
      return res.status(400).json({ error: "Project ID is required" });
    }

    const { name, slug, billingId, planId, favicon, breakpoints, state, globalComponents, stages }: UpdateProjectInput = req.body;

    // Check if project exists
    const getParams = {
      TableName: PROJECTS_TABLE,
      Key: { id },
    };

    const getResult = await dynamoDbClient.send(new GetCommand(getParams));
    if (!getResult.Item) {
      return res.status(404).json({ error: "Project not found" });
    }

    const project = getResult.Item as Project;

    // If slug is being updated, check uniqueness
    if (slug && slug !== project.slug) {
      try {
        const queryParams = {
          TableName: PROJECTS_TABLE,
          IndexName: "WorkspaceIdSlugIndex",
          KeyConditionExpression: "workspaceId = :workspaceId AND slug = :slug",
          ExpressionAttributeValues: {
            ":workspaceId": project.workspaceId,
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
    }

    const now = new Date().toISOString();

    // Build update expression
    const updateExpressions: string[] = [];
    const expressionAttributeValues: Record<string, any> = {
      ":updatedAt": now,
    };

    if (name) {
      updateExpressions.push("#name = :name");
      expressionAttributeValues[":name"] = name;
    }
    if (slug) {
      updateExpressions.push("slug = :slug");
      expressionAttributeValues[":slug"] = slug;
    }
    if (billingId) {
      updateExpressions.push("billingId = :billingId");
      expressionAttributeValues[":billingId"] = billingId;
    }
    if (planId) {
      updateExpressions.push("planId = :planId");
      expressionAttributeValues[":planId"] = planId;
    }
    if (favicon !== undefined) {
      updateExpressions.push("favicon = :favicon");
      expressionAttributeValues[":favicon"] = favicon;
    }
    if (breakpoints) {
      updateExpressions.push("breakpoints = :breakpoints");
      expressionAttributeValues[":breakpoints"] = breakpoints;
    }
    if (state) {
      updateExpressions.push("#state = :state");
      expressionAttributeValues[":state"] = state;
    }
    if (globalComponents) {
      updateExpressions.push("globalComponents = :globalComponents");
      expressionAttributeValues[":globalComponents"] = globalComponents;
    }
    if (stages) {
      updateExpressions.push("stages = :stages");
      expressionAttributeValues[":stages"] = stages;
    }

    updateExpressions.push("updatedAt = :updatedAt");

    const expressionAttributeNames: Record<string, string> = {};
    if (name) {
      expressionAttributeNames["#name"] = "name";
    }
    if (state) {
      expressionAttributeNames["#state"] = "state";
    }

    const updateParams: any = {
      TableName: PROJECTS_TABLE,
      Key: { id },
      UpdateExpression: `SET ${updateExpressions.join(", ")}`,
      ExpressionAttributeValues: expressionAttributeValues,
      ReturnValues: "ALL_NEW" as const,
    };

    if (Object.keys(expressionAttributeNames).length > 0) {
      updateParams.ExpressionAttributeNames = expressionAttributeNames;
    }

    const result = await dynamoDbClient.send(new UpdateCommand(updateParams));

    return res.status(200).json({
      message: "Project updated successfully",
      project: result.Attributes,
    });
  } catch (error) {
    console.error("Error updating project:", error);
    return res.status(500).json({ error: "Failed to update project" });
  }
};
