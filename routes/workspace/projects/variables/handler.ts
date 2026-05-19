import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { v4 as uuidv4 } from "uuid";
import { ProjectVariable } from "../../../../shared/types/projectTypes";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const PROJECTS_TABLE = process.env.PROJECTS_TABLE || "projects";

/**
 * Add a new variable to a page
 * POST /projects/:projectId/stages/:stageId/pages/:pageId/variables
 */
export const addVariable = async (req: Request, res: Response) => {
  try {
    const { projectId, stageId, pageId } = req.params;
    const { variableName, type, defultvalue } = req.body;

    if (!projectId || !stageId || !pageId || !variableName || !type) {
      return res.status(400).json({
        error: "Missing required fields",
        required: ["variableName", "type"],
      });
    }

    const variableId = uuidv4();
    const now = new Date().toISOString();

    const variable: ProjectVariable = {
      id: variableId,
      variableName,
      type,
      defultvalue: defultvalue || "",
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

    if (!pages[pageIndex].variable) {
      pages[pageIndex].variable = [];
    }

    pages[pageIndex].variable.push(variable);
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
      message: "Variable added successfully",
      variable,
      project: result.Attributes,
    });
  } catch (error) {
    console.error("Error adding variable:", error);
    return res.status(500).json({ error: "Failed to add variable" });
  }
};

/**
 * Update a variable
 * PUT /projects/:projectId/stages/:stageId/pages/:pageId/variables/:variableId
 */
export const updateVariable = async (req: Request, res: Response) => {
  try {
    const { projectId, stageId, pageId, variableId } = req.params;
    const { variableName, type, defultvalue } = req.body;

    if (!projectId || !stageId || !pageId || !variableId) {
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

    const variables = pages[pageIndex].variable || [];
    const varIndex = variables.findIndex((v: ProjectVariable) => v.id === variableId);

    if (varIndex === -1) {
      return res.status(404).json({ error: "Variable not found" });
    }

    // Update variable
    if (variableName !== undefined) variables[varIndex].variableName = variableName;
    if (type !== undefined) variables[varIndex].type = type;
    if (defultvalue !== undefined) variables[varIndex].defultvalue = defultvalue;
    variables[varIndex].lastChange = new Date().toISOString();

    pages[pageIndex].variable = variables;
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
      message: "Variable updated successfully",
      variable: variables[varIndex],
      project: result.Attributes,
    });
  } catch (error) {
    console.error("Error updating variable:", error);
    return res.status(500).json({ error: "Failed to update variable" });
  }
};

/**
 * Delete a variable
 * DELETE /projects/:projectId/stages/:stageId/pages/:pageId/variables/:variableId
 */
export const deleteVariable = async (req: Request, res: Response) => {
  try {
    const { projectId, stageId, pageId, variableId } = req.params;

    if (!projectId || !stageId || !pageId || !variableId) {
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

    const variables = pages[pageIndex].variable || [];
    const filteredVariables = variables.filter((v: ProjectVariable) => v.id !== variableId);

    if (filteredVariables.length === variables.length) {
      return res.status(404).json({ error: "Variable not found" });
    }

    pages[pageIndex].variable = filteredVariables;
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

    return res.status(200).json({ message: "Variable deleted successfully" });
  } catch (error) {
    console.error("Error deleting variable:", error);
    return res.status(500).json({ error: "Failed to delete variable" });
  }
};

/**
 * Get all variables for a page
 * GET /projects/:projectId/stages/:stageId/pages/:pageId/variables
 */
export const getVariables = async (req: Request, res: Response) => {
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

    const variables = page.variable || [];

    return res.status(200).json({
      variables,
      count: variables.length,
    });
  } catch (error) {
    console.error("Error fetching variables:", error);
    return res.status(500).json({ error: "Failed to fetch variables" });
  }
};
