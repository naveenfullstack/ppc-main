import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { PageComponent } from "../../../../shared/types/projectTypes";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const PROJECTS_TABLE = process.env.PROJECTS_TABLE || "projects";

/**
 * Add a new component to a page
 * POST /projects/:projectId/stages/:stageId/pages/:pageId/components
 */
export const addComponent = async (req: Request, res: Response) => {
  try {
    const { projectId, stageId, pageId } = req.params;
    const { type, props, children } = req.body;

    if (!projectId || !stageId || !pageId || !type) {
      return res.status(400).json({
        error: "Missing required fields",
        required: ["type"],
      });
    }

    const component: PageComponent = {
      type,
      props: props || {},
      children: children || [],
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

    if (!pages[pageIndex].components) {
      pages[pageIndex].components = [];
    }

    pages[pageIndex].components.push(component);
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

    return res.status(201).json({
      message: "Component added successfully",
      component,
      project: result.Attributes,
    });
  } catch (error) {
    console.error("Error adding component:", error);
    return res.status(500).json({ error: "Failed to add component" });
  }
};

/**
 * Update a component
 * PUT /projects/:projectId/stages/:stageId/pages/:pageId/components/:componentIndex
 */
export const updateComponent = async (req: Request, res: Response) => {
  try {
    const { projectId, stageId, pageId, componentIndex } = req.params;
    const { type, props, children } = req.body;

    if (!projectId || !stageId || !pageId || componentIndex === undefined) {
      return res.status(400).json({ error: "Missing required parameters" });
    }

    const index = parseInt(componentIndex, 10);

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

    const components = pages[pageIndex].components || [];

    if (index < 0 || index >= components.length) {
      return res.status(404).json({ error: "Component not found" });
    }

    // Update component
    if (type !== undefined) components[index].type = type;
    if (props !== undefined) components[index].props = props;
    if (children !== undefined) components[index].children = children;

    pages[pageIndex].components = components;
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
      message: "Component updated successfully",
      component: components[index],
      project: result.Attributes,
    });
  } catch (error) {
    console.error("Error updating component:", error);
    return res.status(500).json({ error: "Failed to update component" });
  }
};

/**
 * Delete a component
 * DELETE /projects/:projectId/stages/:stageId/pages/:pageId/components/:componentIndex
 */
export const deleteComponent = async (req: Request, res: Response) => {
  try {
    const { projectId, stageId, pageId, componentIndex } = req.params;

    if (!projectId || !stageId || !pageId || componentIndex === undefined) {
      return res.status(400).json({ error: "Missing required parameters" });
    }

    const index = parseInt(componentIndex, 10);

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

    const components = pages[pageIndex].components || [];

    if (index < 0 || index >= components.length) {
      return res.status(404).json({ error: "Component not found" });
    }

    components.splice(index, 1);
    pages[pageIndex].components = components;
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

    return res.status(200).json({ message: "Component deleted successfully" });
  } catch (error) {
    console.error("Error deleting component:", error);
    return res.status(500).json({ error: "Failed to delete component" });
  }
};

/**
 * Get all components for a page
 * GET /projects/:projectId/stages/:stageId/pages/:pageId/components
 */
export const getComponents = async (req: Request, res: Response) => {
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

    const components = page.components || [];

    return res.status(200).json({
      components,
      count: components.length,
    });
  } catch (error) {
    console.error("Error fetching components:", error);
    return res.status(500).json({ error: "Failed to fetch components" });
  }
};
