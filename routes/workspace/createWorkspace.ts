import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { v4 as uuidv4 } from "uuid";
import { CreateWorkspaceInput, Workspace } from "../../shared/types/workspaceTypes";
import { invalidateWorkspaceCache } from "../../shared/utils/cache";
import axios from "axios";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE || "";
const USERS_TABLE = process.env.USERS_TABLE || "";
const SUBSCRIPTIONS_TABLE = process.env.SUBSCRIPTIONS_TABLE || "";
const BILLING_API_URL = "https://api.admin.pepcut.com/billing";
const REQUIRED_API_KEY = process.env.REQUIRED_API_KEY || "";
const REQUIRED_CLIENT_ID = process.env.REQUIRED_CLIENT_ID || "";

interface PaymentMethod {
  token: string;
  type: string;
  last4: string;
  expiryMonth: number;
  expiryYear: number;
  default: boolean;
  secondary: boolean;
  cardHolderName: string;
}

export const createWorkspace = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).userId; // Set by auth middleware

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized - userId not found" });
    }

    const {
      assetId,
      companyName,
      billingDate,
      billingID,
      planID,
      s3Url,
      paymentMethod, // Optional: { token, type, last4, expiryMonth, expiryYear, cardHolderName }
    }: CreateWorkspaceInput & { paymentMethod?: Omit<PaymentMethod, 'default' | 'secondary'> } = req.body;

    // Validate required fields
    if (!companyName || !billingID || !planID || !s3Url) {
      return res.status(400).json({
        error: "Missing required fields",
        required: ["companyName", "billingID", "planID", "s3Url"]
      });
    }

    // Step 0: Validate billing and plan
    console.log(`Validating billing ${billingID} and plan ${planID}...`);

    let billingData: any;
    let selectedPlan: any;
    let isPaidPlan = false;
    let paymentMethods: PaymentMethod[] = [];

    try {
      const billingResponse = await axios.get(`${BILLING_API_URL}/${billingID}`, {
        headers: {
          'Content-Type': 'application/json',
          'apiKey': REQUIRED_API_KEY,
          'clientId': REQUIRED_CLIENT_ID,
        }
      });
      billingData = billingResponse.data;

      // Find the plan in the plans array
      selectedPlan = billingData.plans?.find((plan: any) => plan.planId === planID);

      if (!selectedPlan) {
        return res.status(404).json({
          error: "Plan not found",
          message: `Plan ID ${planID} not found in billing ${billingID}`
        });
      }

      // Check if it's a paid plan
      const monthlyPrice = selectedPlan.monthlyPrice ?? 0;
      const annualPrice = selectedPlan.annualPrice ?? 0;
      isPaidPlan = monthlyPrice > 0 || annualPrice > 0;

      console.log(`Plan validation: ${selectedPlan.name} - isPaid: ${isPaidPlan}, monthly: ${monthlyPrice}, annual: ${annualPrice}`);

      // Validate payment method for paid plans
      if (isPaidPlan && !paymentMethod) {
        return res.status(400).json({
          error: "Payment method required",
          message: "This is a paid plan. Card details must be provided.",
          plan: {
            name: selectedPlan.name,
            planId: selectedPlan.planId,
            monthlyPrice: selectedPlan.monthlyPrice,
            annualPrice: selectedPlan.annualPrice
          }
        });
      }

      // Validate payment method fields if provided
      if (paymentMethod) {
        const requiredFields: (keyof Omit<PaymentMethod, 'default' | 'secondary'>)[] = [
          'token', 'type', 'last4', 'expiryMonth', 'expiryYear', 'cardHolderName'
        ];
        const missingFields = requiredFields.filter(field => !paymentMethod[field]);

        if (missingFields.length > 0) {
          return res.status(400).json({
            error: "Incomplete payment method",
            message: "Payment method is missing required fields",
            missingFields
          });
        }

        // Add payment method with default values
        paymentMethods.push({
          ...paymentMethod,
          default: true,
          secondary: false,
        });

        console.log(`Payment method added: ${paymentMethod.type} ending in ${paymentMethod.last4}`);
      }

    } catch (error) {
      console.error("Error validating billing and plan:", error);
      if (axios.isAxiosError(error)) {
        return res.status(error.response?.status || 500).json({
          error: "Billing validation failed",
          message: error.response?.data?.message || "Unable to validate billing information",
          details: error.message
        });
      }
      return res.status(500).json({
        error: "Billing validation failed",
        details: error instanceof Error ? error.message : "Unknown error"
      });
    }

    const workspaceId = uuidv4();
    const subscriptionId = uuidv4();
    const timestamp = new Date().toISOString();

    // Auto-generate billingDate from current date if not provided (format: YYYY-MM-DD)
    const autoBillingDate = billingDate || new Date().toISOString().split('T')[0];

    // Calculate next billing date based on plan (assuming annually if not specified)
    const nextBillingDate = new Date();
    nextBillingDate.setFullYear(nextBillingDate.getFullYear() + 1);

    // Step 1: Create workspace without billing fields
    const workspace: Workspace = {
      workspaceId,
      superAdmins: [userId], // Add creating user as default super admin
      assetId: assetId || "",
      companyName,
      s3Url,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    const params = {
      TableName: WORKSPACE_TABLE,
      Item: workspace,
    };

    await dynamoDbClient.send(new PutCommand(params));

    // Step 2: Create subscription record
    const subscription = {
      subscriptionId,
      workspaceId,
      availableCredits: 0,
      monthToDateCost: 0,
      workspaceBilling: {
        billingId: billingID,
        planId: planID,
        billingDate: autoBillingDate,
        nextBillingDate: nextBillingDate.toISOString().split('T')[0],
        annualy: false,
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
      paymentMethods: paymentMethods, // Add payment methods if provided
      monthlyBudget: {},
      paymentHistory: [],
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
    // Invalidate cache after workspace creation
    invalidateWorkspaceCache(workspaceId, [userId]);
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
