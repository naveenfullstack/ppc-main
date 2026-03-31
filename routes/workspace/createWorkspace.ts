import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { v4 as uuidv4 } from "uuid";
import { CreateWorkspaceInput, Workspace } from "../../shared/types/workspaceTypes";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE || "";
const USERS_TABLE = process.env.USERS_TABLE || "";
const SUBSCRIPTIONS_TABLE = process.env.SUBSCRIPTIONS_TABLE || "";
const BILLING_TABLE = process.env.BILLING_TABLE || "";

export const createWorkspace = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).userId; // Set by auth middleware
    const userEmail = (req as any).email; // Set by auth middleware

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized - userId not found" });
    }

    if (!userEmail) {
      return res.status(401).json({ error: "Unauthorized - user email not found" });
    }

    const {
      assetId,
      companyName,
      billingDate,
      billingID,
      planID,
      s3Url,
    }: CreateWorkspaceInput = req.body;

    // Validate required fields
    if (!companyName || !billingID || !planID) {
      return res.status(400).json({
        error: "Missing required fields",
        required: ["companyName", "billingID", "planID"]
      });
    }

    // Validate billing ID and plan ID from BILLING_TABLE
    try {
      const billingParams = {
        TableName: BILLING_TABLE,
        Key: { billingId: billingID },
      };

      const billingResult = await dynamoDbClient.send(new GetCommand(billingParams));

      if (!billingResult.Item) {
        return res.status(400).json({
          error: "Invalid billing ID",
          message: `Billing ID '${billingID}' does not exist`
        });
      }

      // Check if planID exists within the billing record's plans
      const billingRecord = billingResult.Item;
      const plans = billingRecord.plans || [];

      const planExists = plans.some((plan: any) => plan.id === planID);

      if (!planExists) {
        return res.status(400).json({
          error: "Invalid plan ID",
          message: `Plan ID '${planID}' does not exist in billing '${billingID}'`,
          availablePlans: plans.map((p: any) => ({ id: p.id, name: p.name }))
        });
      }
    } catch (validationError) {
      console.error("Error validating billing/plan:", validationError);
      return res.status(500).json({
        error: "Failed to validate billing and plan",
        details: validationError instanceof Error ? validationError.message : "Unknown error"
      });
    }

    // Generate IDs and timestamp
    const workspaceId = uuidv4();
    const subscriptionId = uuidv4();
    const timestamp = new Date().toISOString();

    // Use billingDate as timestamp or current timestamp
    const autoBillingDate = billingDate || timestamp;

    // Calculate next billing date - one month from billing date
    const nextBillingDate = new Date(autoBillingDate);
    nextBillingDate.setMonth(nextBillingDate.getMonth() + 1);

    // Step 1: Create workspace without billing fields
    const workspace: Workspace = {
      workspaceId,
      superAdmins: [userId], // Add creating user as default super admin
      assetId: assetId || "",
      companyName,
      s3Url: s3Url || "",
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    const params = {
      TableName: WORKSPACE_TABLE,
      Item: workspace,
    };

    await dynamoDbClient.send(new PutCommand(params));

    // Step 2: Create subscription record
    // Set isAnnual from request body if provided, else default to false
    const isAnnual = typeof req.body.isAnnual === 'boolean' ? req.body.isAnnual : false;
    const subscription = {
      fileId: subscriptionId, // Primary key for subscriptions table
      subscriptionId,
      workspaceId,
      availableCredits: 5,
      accountCredits: false,
      monthToDateCost: 0,
      workspaceBilling: {
        billingId: billingID,
        planId: planID,
        billingDate: autoBillingDate,
        nextBillingDate: nextBillingDate.toISOString(),
        isAnnual,
        lastPayment: {},
        usage: {
          bandwidth: 0,
          storage: 0,
          staff: 0,
          webRequests: 0,
          apiRequests: 0,
          customDomains: 0
        },
        paymentDue: {
          amount: 0,
          dueDate: "",
          due: false,
          periodStart: "",
          periodEnd: ""
        }
      },
      subscriptionPlans: [],
      paymentMethods: [],
      monthlyBudget: {},
      createdAt: timestamp,
      updatedAt: timestamp
    };

    const subscriptionParams = {
      TableName: SUBSCRIPTIONS_TABLE,
      Item: subscription,
    };

    await dynamoDbClient.send(new PutCommand(subscriptionParams));
    console.log(`Successfully created subscription ${subscriptionId} for workspace ${workspaceId}`);

    // Step 3: Update workspace with subscriptionId
    const updateWorkspaceParams = {
      TableName: WORKSPACE_TABLE,
      Key: { workspaceId },
      UpdateExpression: "SET subscriptionId = :subscriptionId, updatedAt = :updatedAt",
      ExpressionAttributeValues: {
        ":subscriptionId": subscriptionId,
        ":updatedAt": timestamp,
      },
    };

    await dynamoDbClient.send(new UpdateCommand(updateWorkspaceParams));
    console.log(`Successfully linked subscription ${subscriptionId} to workspace ${workspaceId}`);

    // Update user's workspaces array - add workspace ID to user
    try {
      // Get current user to check if workspaces exist
      const getUserParams = {
        TableName: USERS_TABLE,
        Key: { userId },
      };

      const userResult = await dynamoDbClient.send(new GetCommand(getUserParams));

      if (userResult.Item) {
        const currentWorkspaces = userResult.Item.workspaces || [];

        // Add new workspace ID to existing array
        const updatedWorkspaces = [...currentWorkspaces, workspaceId];

        const updateUserParams = {
          TableName: USERS_TABLE,
          Key: { userId },
          UpdateExpression: "SET workspaces = :workspaces, lastUpdated = :lastUpdated",
          ExpressionAttributeValues: {
            ":workspaces": updatedWorkspaces,
            ":lastUpdated": timestamp,
          },
        };

        console.log("Updating user with:", { userId, newWorkspaceId: workspaceId, totalWorkspaces: updatedWorkspaces.length });

        await dynamoDbClient.send(new UpdateCommand(updateUserParams));
        console.log(`Successfully added workspace ${workspaceId} to user ${userId}`);
      } else {
        console.error(`User ${userId} not found in database - Cannot add workspace to user`);
      }
    } catch (userUpdateError) {
      console.error("Error updating user workspaces:", userUpdateError);
      // Don't fail the request if user update fails, workspace is already created
    }
    return res.status(201).json({
      message: "Workspace created successfully",
      workspace: {
        ...workspace,
        subscriptionId
      },
      subscriptionId,
    });
  } catch (error) {
    console.error("Error creating workspace:", error);
    return res.status(500).json({
      error: "Could not create workspace",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
};
