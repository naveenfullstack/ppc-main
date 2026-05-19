import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { v4 as uuidv4 } from "uuid";
import { GlobalComponent } from "../../../../shared/types/projectTypes";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const PROJECTS_TABLE = process.env.PROJECTS_TABLE || "projects";

/**
 * Add a new global component to a project
 * POST /projects/:projectId/global-components
 */
export const addGlobalComponent = async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;
    const { name, functions, variable, css, html } = req.body;

    if (!projectId || !name) {
      return res.status(400).json({
        error: "Missing required fields",
        required: ["name"],
      });
    }

    const componentId = uuidv4();
    const globalComponent: GlobalComponent = {
      id: componentId,
      name,
      functions: functions || [],
      variable: variable || [],
      css: css || "",
      html: html || "",
    };

    const updateParams = {
      TableName: PROJECTS_TABLE,
      Key: { id: projectId },
      UpdateExpression: "SET globalComponents = list_append(if_not_exists(globalComponents, :empty_list), :component), updatedAt = :now",
      ExpressionAttributeValues: {
        ":empty_list": [],
        ":component": [globalComponent],
        ":now": new Date().toISOString(),
      },
      ReturnValues: "ALL_NEW" as const,
    };

    const result = await dynamoDbClient.send(new UpdateCommand(updateParams));

    return res.status(201).json({
      message: "Global component added successfully",
      component: globalComponent,
      project: result.Attributes,
    });
  } catch (error) {
    console.error("Error adding global component:", error);
    return res.status(500).json({ error: "Failed to add global component" });
  }
};

/**
 * Update a global component
 * PUT /projects/:projectId/global-components/:componentId
 */
export const updateGlobalComponent = async (req: Request, res: Response) => {
  try {
    const { projectId, componentId } = req.params;
    const { name, functions, variable, css, html } = req.body;

    if (!projectId || !componentId) {
      return res.status(400).json({ error: "Missing projectId or componentId" });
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
    const components = project.globalComponents || [];
    const componentIndex = components.findIndex((c: GlobalComponent) => c.id === componentId);

    if (componentIndex === -1) {
      return res.status(404).json({ error: "Global component not found" });
    }

    // Update component
    if (name !== undefined) components[componentIndex].name = name;
    if (functions !== undefined) components[componentIndex].functions = functions;
    if (variable !== undefined) components[componentIndex].variable = variable;
    if (css !== undefined) components[componentIndex].css = css;
    if (html !== undefined) components[componentIndex].html = html;

    const updateParams = {
      TableName: PROJECTS_TABLE,
      Key: { id: projectId },
      UpdateExpression: "SET globalComponents = :components, updatedAt = :now",
      ExpressionAttributeValues: {
        ":components": components,
        ":now": new Date().toISOString(),
      },
      ReturnValues: "ALL_NEW" as const,
    };

    const result = await dynamoDbClient.send(new UpdateCommand(updateParams));

    return res.status(200).json({
      message: "Global component updated successfully",
      component: components[componentIndex],
      project: result.Attributes,
    });
  } catch (error) {
    console.error("Error updating global component:", error);
    return res.status(500).json({ error: "Failed to update global component" });
  }
};

/**
 * Delete a global component
 * DELETE /projects/:projectId/global-components/:componentId
 */
export const deleteGlobalComponent = async (req: Request, res: Response) => {
  try {
    const { projectId, componentId } = req.params;

    if (!projectId || !componentId) {
      return res.status(400).json({ error: "Missing projectId or componentId" });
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
    const components = project.globalComponents || [];
    const filteredComponents = components.filter((c: GlobalComponent) => c.id !== componentId);

    if (filteredComponents.length === components.length) {
      return res.status(404).json({ error: "Global component not found" });
    }

    const updateParams = {
      TableName: PROJECTS_TABLE,
      Key: { id: projectId },
      UpdateExpression: "SET globalComponents = :components, updatedAt = :now",
      ExpressionAttributeValues: {
        ":components": filteredComponents,
        ":now": new Date().toISOString(),
      },
      ReturnValues: "ALL_NEW" as const,
    };

    await dynamoDbClient.send(new UpdateCommand(updateParams));

    return res.status(200).json({ message: "Global component deleted successfully" });
  } catch (error) {
    console.error("Error deleting global component:", error);
    return res.status(500).json({ error: "Failed to delete global component" });
  }
};

/**
 * Get all global components for a project
 * GET /projects/:projectId/global-components
 */
export const getGlobalComponents = async (req: Request, res: Response) => {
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

    const components = result.Item.globalComponents || [];

    return res.status(200).json({
      components,
      count: components.length,
    });
  } catch (error) {
    console.error("Error fetching global components:", error);
    return res.status(500).json({ error: "Failed to fetch global components" });
  }
};
