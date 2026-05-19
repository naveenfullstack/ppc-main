import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { v4 as uuidv4 } from "uuid";
import { Page } from "../../../../shared/types/projectTypes";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const PROJECTS_TABLE = process.env.PROJECTS_TABLE || "projects";

/**
 * Add a new page to a stage
 * POST /projects/:projectId/stages/:stageId/pages
 */
export const addPage = async (req: Request, res: Response) => {
  try {
    const { projectId, stageId } = req.params;
    const { path, seo, css, html, components, functions, variable } = req.body;

    if (!projectId || !stageId || !path) {
      return res.status(400).json({
        error: "Missing required fields",
        required: ["path"],
      });
    }

    const pageId = uuidv4();

    const page: Page = {
      id: pageId,
      path,
      seo: seo || {
        title: "",
        description: "",
        keywords: [],
        socialTitle: "",
        socialImage: "",
        socialDescription: "",
      },
      css: css || "",
      html: html || "",
      components: components || [],
      functions: functions || [],
      variable: variable || [],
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

    if (!stages[stageIndex].pages) {
      stages[stageIndex].pages = [];
    }

    stages[stageIndex].pages.push(page);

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
      message: "Page added successfully",
      page,
      project: result.Attributes,
    });
  } catch (error) {
    console.error("Error adding page:", error);
    return res.status(500).json({ error: "Failed to add page" });
  }
};

/**
 * Update a page
 * PUT /projects/:projectId/stages/:stageId/pages/:pageId
 */
export const updatePage = async (req: Request, res: Response) => {
  try {
    const { projectId, stageId, pageId } = req.params;
    const { path, seo, css, html, components, functions, variable } = req.body;

    if (!projectId || !stageId || !pageId) {
      return res.status(400).json({ error: "Missing projectId, stageId, or pageId" });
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
    const pageIndex = pages.findIndex((p: Page) => p.id === pageId);

    if (pageIndex === -1) {
      return res.status(404).json({ error: "Page not found" });
    }

    // Update page
    if (path !== undefined) pages[pageIndex].path = path;
    if (seo !== undefined) pages[pageIndex].seo = seo;
    if (css !== undefined) pages[pageIndex].css = css;
    if (html !== undefined) pages[pageIndex].html = html;
    if (components !== undefined) pages[pageIndex].components = components;
    if (functions !== undefined) pages[pageIndex].functions = functions;
    if (variable !== undefined) pages[pageIndex].variable = variable;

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
      message: "Page updated successfully",
      page: pages[pageIndex],
      project: result.Attributes,
    });
  } catch (error) {
    console.error("Error updating page:", error);
    return res.status(500).json({ error: "Failed to update page" });
  }
};

/**
 * Delete a page
 * DELETE /projects/:projectId/stages/:stageId/pages/:pageId
 */
export const deletePage = async (req: Request, res: Response) => {
  try {
    const { projectId, stageId, pageId } = req.params;

    if (!projectId || !stageId || !pageId) {
      return res.status(400).json({ error: "Missing projectId, stageId, or pageId" });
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
    const filteredPages = pages.filter((p: Page) => p.id !== pageId);

    if (filteredPages.length === pages.length) {
      return res.status(404).json({ error: "Page not found" });
    }

    stages[stageIndex].pages = filteredPages;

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

    return res.status(200).json({ message: "Page deleted successfully" });
  } catch (error) {
    console.error("Error deleting page:", error);
    return res.status(500).json({ error: "Failed to delete page" });
  }
};

/**
 * Get a specific page
 * GET /projects/:projectId/stages/:stageId/pages/:pageId
 */
export const getPage = async (req: Request, res: Response) => {
  try {
    const { projectId, stageId, pageId } = req.params;

    if (!projectId || !stageId || !pageId) {
      return res.status(400).json({ error: "Missing projectId, stageId, or pageId" });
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
    const page = pages.find((p: Page) => p.id === pageId);

    if (!page) {
      return res.status(404).json({ error: "Page not found" });
    }

    return res.status(200).json(page);
  } catch (error) {
    console.error("Error fetching page:", error);
    return res.status(500).json({ error: "Failed to fetch page" });
  }
};

/**
 * Get all pages for a stage
 * GET /projects/:projectId/stages/:stageId/pages
 */
export const getPages = async (req: Request, res: Response) => {
  try {
    const { projectId, stageId } = req.params;

    if (!projectId || !stageId) {
      return res.status(400).json({ error: "Missing projectId or stageId" });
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

    return res.status(200).json({
      pages,
      count: pages.length,
    });
  } catch (error) {
    console.error("Error fetching pages:", error);
    return res.status(500).json({ error: "Failed to fetch pages" });
  }
};
