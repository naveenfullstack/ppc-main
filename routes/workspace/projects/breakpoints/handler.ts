import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { v4 as uuidv4 } from "uuid";
import { Breakpoint } from "../../../../shared/types/projectTypes";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const PROJECTS_TABLE = process.env.PROJECTS_TABLE || "projects";

/**
 * Add a new breakpoint to a project
 * POST /projects/:projectId/breakpoints
 */
export const addBreakpoint = async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;
    const { name, minWidth, maxWidth } = req.body;

    if (!projectId || !name || (minWidth === undefined && maxWidth === undefined)) {
      return res.status(400).json({
        error: "Missing required fields",
        required: ["name", "minWidth or maxWidth"],
      });
    }

    const breakpointId = uuidv4();
    const breakpoint: Breakpoint = {
      id: breakpointId,
      name,
      minWidth,
      maxWidth,
    };

    const updateParams = {
      TableName: PROJECTS_TABLE,
      Key: { id: projectId },
      UpdateExpression: "SET breakpoints = list_append(if_not_exists(breakpoints, :empty_list), :breakpoint), updatedAt = :now",
      ExpressionAttributeValues: {
        ":empty_list": [],
        ":breakpoint": [breakpoint],
        ":now": new Date().toISOString(),
      },
      ReturnValues: "ALL_NEW" as const,
    };

    const result = await dynamoDbClient.send(new UpdateCommand(updateParams));

    return res.status(201).json({
      message: "Breakpoint added successfully",
      breakpoint,
      project: result.Attributes,
    });
  } catch (error) {
    console.error("Error adding breakpoint:", error);
    return res.status(500).json({ error: "Failed to add breakpoint" });
  }
};

/**
 * Update a breakpoint
 * PUT /projects/:projectId/breakpoints/:breakpointId
 */
export const updateBreakpoint = async (req: Request, res: Response) => {
  try {
    const { projectId, breakpointId } = req.params;
    const { name, minWidth, maxWidth } = req.body;

    if (!projectId || !breakpointId) {
      return res.status(400).json({ error: "Missing projectId or breakpointId" });
    }

    if (!name && minWidth === undefined && maxWidth === undefined) {
      return res.status(400).json({
        error: "At least one field is required to update",
        fields: ["name", "minWidth", "maxWidth"]
      });
    }

    // Get the project
    const getParams = {
      TableName: PROJECTS_TABLE,
      Key: { id: projectId },
    };

    const getResult = await dynamoDbClient.send(new GetCommand(getParams));
    if (!getResult.Item) {
      return res.status(404).json({ error: "Project not found" });
    }

    const project = getResult.Item;
    const breakpoints = project.breakpoints || [];
    const breakpointIndex = breakpoints.findIndex((bp: Breakpoint) => bp.id === breakpointId);

    if (breakpointIndex === -1) {
      return res.status(404).json({ error: "Breakpoint not found" });
    }

    // Update breakpoint
    if (name !== undefined) breakpoints[breakpointIndex].name = name;
    if (minWidth !== undefined) breakpoints[breakpointIndex].minWidth = minWidth;
    if (maxWidth !== undefined) breakpoints[breakpointIndex].maxWidth = maxWidth;

    const updateParams = {
      TableName: PROJECTS_TABLE,
      Key: { id: projectId },
      UpdateExpression: "SET breakpoints = :breakpoints, updatedAt = :now",
      ExpressionAttributeValues: {
        ":breakpoints": breakpoints,
        ":now": new Date().toISOString(),
      },
      ReturnValues: "ALL_NEW" as const,
    };

    const result = await dynamoDbClient.send(new UpdateCommand(updateParams));

    return res.status(200).json({
      message: "Breakpoint updated successfully",
      breakpoint: breakpoints[breakpointIndex],
      project: result.Attributes,
    });
  } catch (error) {
    console.error("Error updating breakpoint:", error);
    return res.status(500).json({ error: "Failed to update breakpoint" });
  }
};

/**
 * Delete a breakpoint
 * DELETE /projects/:projectId/breakpoints/:breakpointId
 */
export const deleteBreakpoint = async (req: Request, res: Response) => {
  try {
    const { projectId, breakpointId } = req.params;

    if (!projectId || !breakpointId) {
      return res.status(400).json({ error: "Missing projectId or breakpointId" });
    }

    // Get the project
    const getParams = {
      TableName: PROJECTS_TABLE,
      Key: { id: projectId },
    };

    const getResult = await dynamoDbClient.send(new GetCommand(getParams));
    if (!getResult.Item) {
      return res.status(404).json({ error: "Project not found" });
    }

    const project = getResult.Item;
    const breakpoints = project.breakpoints || [];
    const filteredBreakpoints = breakpoints.filter((bp: Breakpoint) => bp.id !== breakpointId);

    if (filteredBreakpoints.length === breakpoints.length) {
      return res.status(404).json({ error: "Breakpoint not found" });
    }

    const updateParams = {
      TableName: PROJECTS_TABLE,
      Key: { id: projectId },
      UpdateExpression: "SET breakpoints = :breakpoints, updatedAt = :now",
      ExpressionAttributeValues: {
        ":breakpoints": filteredBreakpoints,
        ":now": new Date().toISOString(),
      },
      ReturnValues: "ALL_NEW" as const,
    };

    await dynamoDbClient.send(new UpdateCommand(updateParams));

    return res.status(200).json({ message: "Breakpoint deleted successfully" });
  } catch (error) {
    console.error("Error deleting breakpoint:", error);
    return res.status(500).json({ error: "Failed to delete breakpoint" });
  }
};

/**
 * Get all breakpoints for a project
 * GET /projects/:projectId/breakpoints
 */
export const getBreakpoints = async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;

    if (!projectId) {
      return res.status(400).json({ error: "Missing projectId" });
    }

    const getParams = {
      TableName: PROJECTS_TABLE,
      Key: { id: projectId },
    };

    const result = await dynamoDbClient.send(new GetCommand(getParams));
    if (!result.Item) {
      return res.status(404).json({ error: "Project not found" });
    }

    const breakpoints = result.Item.breakpoints || [];

    return res.status(200).json({
      breakpoints,
      count: breakpoints.length,
    });
  } catch (error) {
    console.error("Error fetching breakpoints:", error);
    return res.status(500).json({ error: "Failed to fetch breakpoints" });
  }
};
