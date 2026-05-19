import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { v4 as uuidv4 } from "uuid";
import { ProjectFunction } from "../../../../shared/types/projectTypes";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const PROJECTS_TABLE = process.env.PROJECTS_TABLE || "projects";

/**
 * Add a new function to a page
 * POST /projects/:projectId/stages/:stageId/pages/:pageId/functions
 */
export const addFunction = async (req: Request, res: Response) => {
  try {
    const { projectId, stageId, pageId } = req.params;
    const { functionName, script } = req.body;

    if (!projectId || !stageId || !pageId || !functionName || !script) {
      return res.status(400).json({
        error: "Missing required fields",
        required: ["functionName", "script"],
      });
    }

    const functionId = uuidv4();
    const now = new Date().toISOString();

    const projectFunction: ProjectFunction = {
      id: functionId,
      functionName,
      script,
      lastChange: now,
    };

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
    const stages = project.stages || [];
    const stageIndex = stages.findIndex((s: any) => s.id === stageId);

    if (stageIndex === -1) {
      return res.status(404).json({ error: "Stage not found" });
    }

    const pages = stages[stageIndex].pages || [];
    const pageIndex = pages.findIndex((p: any) => p.id === pageId);

    if (pageIndex === -1) {
      return res.status(404).json({ error: "Page not found" });
    }

    if (!pages[pageIndex].functions) {
      pages[pageIndex].functions = [];
    }

    pages[pageIndex].functions.push(projectFunction);
    stages[stageIndex].pages = pages;

    const updateParams = {
      TableName: PROJECTS_TABLE,
      Key: { id: projectId },
      UpdateExpression: "SET stages = :stages, updatedAt = :now",
      ExpressionAttributeValues: {
        ":stages": stages,
        ":now": now,
      },
      ReturnValues: "ALL_NEW" as const,
    };

    const result = await dynamoDbClient.send(new UpdateCommand(updateParams));

    return res.status(201).json({
      message: "Function added successfully",
      function: projectFunction,
      project: result.Attributes,
    });
  } catch (error) {
    console.error("Error adding function:", error);
    return res.status(500).json({ error: "Failed to add function" });
  }
};

/**
 * Update a function
 * PUT /projects/:projectId/stages/:stageId/pages/:pageId/functions/:functionId
 */
export const updateFunction = async (req: Request, res: Response) => {
  try {
    const { projectId, stageId, pageId, functionId } = req.params;
    const { functionName, script } = req.body;

    if (!projectId || !stageId || !pageId || !functionId) {
      return res.status(400).json({ error: "Missing required parameters" });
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
    const stages = project.stages || [];
    const stageIndex = stages.findIndex((s: any) => s.id === stageId);

    if (stageIndex === -1) {
      return res.status(404).json({ error: "Stage not found" });
    }

    const pages = stages[stageIndex].pages || [];
    const pageIndex = pages.findIndex((p: any) => p.id === pageId);

    if (pageIndex === -1) {
      return res.status(404).json({ error: "Page not found" });
    }

    const functions = pages[pageIndex].functions || [];
    const funcIndex = functions.findIndex((f: ProjectFunction) => f.id === functionId);

    if (funcIndex === -1) {
      return res.status(404).json({ error: "Function not found" });
    }

    // Update function
    if (functionName !== undefined) functions[funcIndex].functionName = functionName;
    if (script !== undefined) functions[funcIndex].script = script;
    functions[funcIndex].lastChange = new Date().toISOString();

    pages[pageIndex].functions = functions;
    stages[stageIndex].pages = pages;

    const updateParams = {
      TableName: PROJECTS_TABLE,
      Key: { id: projectId },
      UpdateExpression: "SET stages = :stages, updatedAt = :now",
      ExpressionAttributeValues: {
        ":stages": stages,
        ":now": new Date().toISOString(),
      },
      ReturnValues: "ALL_NEW" as const,
    };

    const result = await dynamoDbClient.send(new UpdateCommand(updateParams));

    return res.status(200).json({
      message: "Function updated successfully",
      function: functions[funcIndex],
      project: result.Attributes,
    });
  } catch (error) {
    console.error("Error updating function:", error);
    return res.status(500).json({ error: "Failed to update function" });
  }
};

/**
 * Delete a function
 * DELETE /projects/:projectId/stages/:stageId/pages/:pageId/functions/:functionId
 */
export const deleteFunction = async (req: Request, res: Response) => {
  try {
    const { projectId, stageId, pageId, functionId } = req.params;

    if (!projectId || !stageId || !pageId || !functionId) {
      return res.status(400).json({ error: "Missing required parameters" });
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
    const stages = project.stages || [];
    const stageIndex = stages.findIndex((s: any) => s.id === stageId);

    if (stageIndex === -1) {
      return res.status(404).json({ error: "Stage not found" });
    }

    const pages = stages[stageIndex].pages || [];
    const pageIndex = pages.findIndex((p: any) => p.id === pageId);

    if (pageIndex === -1) {
      return res.status(404).json({ error: "Page not found" });
    }

    const functions = pages[pageIndex].functions || [];
    const filteredFunctions = functions.filter((f: ProjectFunction) => f.id !== functionId);

    if (filteredFunctions.length === functions.length) {
      return res.status(404).json({ error: "Function not found" });
    }

    pages[pageIndex].functions = filteredFunctions;
    stages[stageIndex].pages = pages;

    const updateParams = {
      TableName: PROJECTS_TABLE,
      Key: { id: projectId },
      UpdateExpression: "SET stages = :stages, updatedAt = :now",
      ExpressionAttributeValues: {
        ":stages": stages,
        ":now": new Date().toISOString(),
      },
      ReturnValues: "ALL_NEW" as const,
    };

    await dynamoDbClient.send(new UpdateCommand(updateParams));

    return res.status(200).json({ message: "Function deleted successfully" });
  } catch (error) {
    console.error("Error deleting function:", error);
    return res.status(500).json({ error: "Failed to delete function" });
  }
};

/**
 * Get all functions for a page
 * GET /projects/:projectId/stages/:stageId/pages/:pageId/functions
 */
export const getFunctions = async (req: Request, res: Response) => {
  try {
    const { projectId, stageId, pageId } = req.params;

    if (!projectId || !stageId || !pageId) {
      return res.status(400).json({ error: "Missing required parameters" });
    }

    const getParams = {
      TableName: PROJECTS_TABLE,
      Key: { id: projectId },
    };

    const result = await dynamoDbClient.send(new GetCommand(getParams));
    if (!result.Item) {
      return res.status(404).json({ error: "Project not found" });
    }

    const stages = result.Item.stages || [];
    const stage = stages.find((s: any) => s.id === stageId);

    if (!stage) {
      return res.status(404).json({ error: "Stage not found" });
    }

    const pages = stage.pages || [];
    const page = pages.find((p: any) => p.id === pageId);

    if (!page) {
      return res.status(404).json({ error: "Page not found" });
    }

    const functions = page.functions || [];

    return res.status(200).json({
      functions,
      count: functions.length,
    });
  } catch (error) {
    console.error("Error fetching functions:", error);
    return res.status(500).json({ error: "Failed to fetch functions" });
  }
};
