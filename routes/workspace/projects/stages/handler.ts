import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { v4 as uuidv4 } from "uuid";
import { Stage } from "../../../../shared/types/projectTypes";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const PROJECTS_TABLE = process.env.PROJECTS_TABLE || "projects";

/**
 * Add a new stage to a project
 * POST /projects/:projectId/stages
 */
export const addStage = async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;
    const { stageName, domain, envirementId } = req.body;

    if (!projectId || !stageName ) {
      return res.status(400).json({
        error: "Missing required fields",
        required: ["stageName", "domain", "envirementId"],
      });
    }

    const stageId = uuidv4();
    const now = new Date().toISOString();

    const homePage = {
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
    };

    const stage: Stage = {
      id: stageId,
      stageName,
      domain,
      envirementId,
      lastChange: now,
      pages: [homePage],
    };

    const updateParams = {
      TableName: PROJECTS_TABLE,
      Key: { id: projectId },
      UpdateExpression: "SET stages = list_append(if_not_exists(stages, :empty_list), :stage), updatedAt = :now",
      ExpressionAttributeValues: {
        ":empty_list": [],
        ":stage": [stage],
        ":now": now,
      },
      ReturnValues: "ALL_NEW" as const,
    };

    const result = await dynamoDbClient.send(new UpdateCommand(updateParams));

    return res.status(201).json({
      message: "Stage added successfully",
      stage,
      project: result.Attributes,
    });
  } catch (error) {
    console.error("Error adding stage:", error);
    return res.status(500).json({ error: "Failed to add stage" });
  }
};

/**
 * Update a stage
 * PUT /projects/:projectId/stages/:stageId
 */
export const updateStage = async (req: Request, res: Response) => {
  try {
    const { projectId, stageId } = req.params;
    const { stageName, domain, envirementId } = req.body;

    if (!projectId || !stageId) {
      return res.status(400).json({ error: "Missing projectId or stageId" });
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
    const stageIndex = stages.findIndex((s: Stage) => s.id === stageId);

    if (stageIndex === -1) {
      return res.status(404).json({ error: "Stage not found" });
    }

    // Update stage
    if (stageName !== undefined) stages[stageIndex].stageName = stageName;
    if (domain !== undefined) stages[stageIndex].domain = domain;
    if (envirementId !== undefined) stages[stageIndex].envirementId = envirementId;
    stages[stageIndex].lastChange = new Date().toISOString();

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
      message: "Stage updated successfully",
      stage: stages[stageIndex],
      project: result.Attributes,
    });
  } catch (error) {
    console.error("Error updating stage:", error);
    return res.status(500).json({ error: "Failed to update stage" });
  }
};

/**
 * Delete a stage
 * DELETE /projects/:projectId/stages/:stageId
 */
export const deleteStage = async (req: Request, res: Response) => {
  try {
    const { projectId, stageId } = req.params;

    if (!projectId || !stageId) {
      return res.status(400).json({ error: "Missing projectId or stageId" });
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
    const filteredStages = stages.filter((s: Stage) => s.id !== stageId);

    if (filteredStages.length === stages.length) {
      return res.status(404).json({ error: "Stage not found" });
    }

    const updateParams = {
      TableName: PROJECTS_TABLE,
      Key: { id: projectId },
      UpdateExpression: "SET stages = :stages, updatedAt = :now",
      ExpressionAttributeValues: {
        ":stages": filteredStages,
        ":now": new Date().toISOString(),
      },
      ReturnValues: "ALL_NEW" as const,
    };

    await dynamoDbClient.send(new UpdateCommand(updateParams));

    return res.status(200).json({ message: "Stage deleted successfully" });
  } catch (error) {
    console.error("Error deleting stage:", error);
    return res.status(500).json({ error: "Failed to delete stage" });
  }
};

/**
 * Get all stages for a project
 * GET /projects/:projectId/stages
 */
export const getStages = async (req: Request, res: Response) => {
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

    const stages = result.Item.stages || [];

    return res.status(200).json({
      stages,
      count: stages.length,
    });
  } catch (error) {
    console.error("Error fetching stages:", error);
    return res.status(500).json({ error: "Failed to fetch stages" });
  }
};
