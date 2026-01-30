import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { v4 as uuidv4 } from "uuid";
import axios from "axios";
import { CreateWorkspaceInput, Workspace } from "../../shared/types/workspaceTypes";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE || "";
const USERS_TABLE = process.env.USERS_TABLE || "";
const SUBSCRIPTIONS_TABLE = process.env.SUBSCRIPTIONS_TABLE || "";
const BILLING_TABLE = process.env.BILLING_TABLE || "";
const PAYMENT_HISTORY_TABLE = process.env.PAYMENT_HISTORY_TABLE || "";

const TWOCHECKOUT_MERCHANT_CODE = process.env.TWOCHECKOUT_MERCHANT_CODE || "";
const TWOCHECKOUT_SECRET_KEY = process.env.TWOCHECKOUT_SECRET_KEY || "";

interface PaymentMethod {
  token: string;
  cardType: string;
  last4: string;
  expiryMonth: string;
  expiryYear: string;
  default: boolean;
  secondary: boolean;
  cardHolderName?: string;
}

interface PaymentMethodInput {
  token: string;
  cardHolderName?: string;
}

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
      paymentMethod, // { token, cardHolderName? }
    }: CreateWorkspaceInput & { paymentMethod?: PaymentMethodInput } = req.body;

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

      // Find the specific plan to check if it's a paid plan
      const selectedPlan = plans.find((plan: any) => plan.id === planID);

      // A plan is considered paid if:
      // 1. payAsYouGo is true (pay-as-you-go is always paid, even with 0 base price), OR
      // 2. monthlyPrice > 0, OR
      // 3. annualPrice > 0
      const isPaidPlan =
        selectedPlan?.payAsYouGo === true ||
        (selectedPlan?.monthlyPrice && selectedPlan.monthlyPrice > 0) ||
        (selectedPlan?.annualPrice && selectedPlan.annualPrice > 0);

      // Require payment method for paid plans
      if (isPaidPlan && !paymentMethod) {
        return res.status(400).json({
          error: "Payment method required for paid plans",
          message: "Please provide payment method details (token, type, last4, expiryMonth, expiryYear) for paid plans",
          planType: selectedPlan?.payAsYouGo ? "pay-as-you-go" : "subscription"
        });
      }

      if (isPaidPlan && paymentMethod && !paymentMethod.token) {
        return res.status(400).json({
          error: "Payment token required",
          message: "Payment method must include a valid token for paid plans"
        });
      }
    } catch (validationError) {
      console.error("Error validating billing/plan:", validationError);
      return res.status(500).json({
        error: "Failed to validate billing and plan",
        details: validationError instanceof Error ? validationError.message : "Unknown error"
      });
    }

    // Generate IDs and timestamp before payment processing
    const workspaceId = uuidv4();
    const subscriptionId = uuidv4();
    const timestamp = new Date().toISOString();

    // Process payment for paid plans via 2checkout
    let paymentMethods: PaymentMethod[] = [];
    let lastPaymentDetails = {};
    let chargeAmount = 0;

    // Get selected plan details for charging
    const billingParams = {
      TableName: BILLING_TABLE,
      Key: { billingId: billingID },
    };
    const billingResult = await dynamoDbClient.send(new GetCommand(billingParams));
    const plans = billingResult.Item?.plans || [];
    const selectedPlan = plans.find((plan: any) => plan.id === planID);

    const isPaidPlan =
      selectedPlan?.payAsYouGo === true ||
      (selectedPlan?.monthlyPrice && selectedPlan.monthlyPrice > 0) ||
      (selectedPlan?.annualPrice && selectedPlan.annualPrice > 0);

    if (isPaidPlan && paymentMethod) {
      try {
        // Determine charge amount
        if (selectedPlan?.payAsYouGo) {
          chargeAmount = 1; // 1 USD for pay-as-you-go
        } else {
          chargeAmount = selectedPlan?.monthlyPrice || 0;
        }

        console.log(`Processing payment of $${chargeAmount} via 2checkout (sandbox mode)...`);

        // For sandbox mode, use mock payment until 2checkout credentials are properly configured
        const useMockPayment = true; // Set to false when ready to use real 2checkout

        if (useMockPayment) {
          console.log('Using mock payment for sandbox testing...');
          const mockOrderId = `SANDBOX-${uuidv4().substring(0, 8)}`;

          // Mock payment method details (token from 2pay.js is a UUID, not card number)
          paymentMethods.push({
            token: paymentMethod.token,
            cardType: 'Visa', // Generic type since we don't have card details from token
            last4: '****', // Placeholder since token is UUID
            expiryMonth: '12',
            expiryYear: '2028',
            default: true,
            secondary: false,
            cardHolderName: paymentMethod.cardHolderName,
          });

          // Store last payment details
          lastPaymentDetails = {
            orderId: mockOrderId,
            amount: chargeAmount,
            currency: 'USD',
            paymentDate: new Date().toISOString(),
            status: 'SUCCESS',
            method: 'CARD',
            environment: 'SANDBOX_MOCK',
          };

          console.log(`Payment processed (mock): ${mockOrderId} - Token: ${paymentMethod.token}`);
        } else {
          // Generate HMAC signature for 2checkout
          const crypto = require('crypto');
          const gmtDate = new Date().toUTCString();
          const stringToHash = `${TWOCHECKOUT_MERCHANT_CODE.length}${TWOCHECKOUT_MERCHANT_CODE}${gmtDate.length}${gmtDate}`;
          const hash = crypto
            .createHmac('sha256', TWOCHECKOUT_SECRET_KEY)
            .update(stringToHash)
            .digest('hex');

          // Call 2checkout API to process payment (sandbox)
          // Token from 2pay.js is used as payment source
          const twoCheckoutResponse = await axios.post(
            'https://api.2checkout.com/rest/6.0/orders/',
            {
              MerchantCode: TWOCHECKOUT_MERCHANT_CODE,
              Currency: 'USD',
              Country: 'US',
              CustomerIP: req.ip || '0.0.0.0',
              ExternalReference: `workspace-${uuidv4()}`,
              Source: paymentMethod.token, // 2pay.js token
              BillingDetails: {
                FirstName: paymentMethod.cardHolderName?.split(' ')[0] || 'Customer',
                LastName: paymentMethod.cardHolderName?.split(' ').slice(1).join(' ') || 'Name',
                CountryCode: 'US',
                Email: userEmail,
              },
              Items: [
                {
                  Name: selectedPlan?.name || 'Workspace Plan',
                  Description: selectedPlan?.description || 'Workspace subscription',
                  Quantity: 1,
                  IsDynamic: true,
                  Tangible: false,
                  PurchaseType: 'PRODUCT',
                  Price: {
                    Amount: chargeAmount,
                    Type: 'CUSTOM',
                  },
                  RecurringOptions: {
                    CycleLength: 1,
                    CycleUnit: 'MONTH',
                  },
                },
              ],
              PaymentDetails: {
                Type: 'TEST',
                Currency: 'USD',
                CustomerIP: req.ip || '0.0.0.0',
              },
            },
            {
              headers: {
                'Content-Type': 'application/json',
                'X-Avangate-Authentication': `code="${TWOCHECKOUT_MERCHANT_CODE}" date="${gmtDate}" hash="${hash}"`,
              },
            }
          );

          const orderData = twoCheckoutResponse.data;
          console.log('2checkout payment successful (sandbox):', orderData.order_id || orderData.RefNo);

          // Extract payment method details from 2checkout response
          const paymentMethodDetails = orderData.payment_method || orderData.PaymentDetails || {};

          paymentMethods.push({
            token: paymentMethod.token,
            cardType: paymentMethodDetails.card_type || paymentMethodDetails.Type || paymentMethodDetails.CardType || 'CARD',
            last4: paymentMethodDetails.last4 || paymentMethodDetails.Last4 || '****',
            expiryMonth: paymentMethodDetails.exp_month || paymentMethodDetails.ExpirationMonth || '12',
            expiryYear: paymentMethodDetails.exp_year || paymentMethodDetails.ExpirationYear || '2028',
            default: true,
            secondary: false,
            cardHolderName: paymentMethod.cardHolderName,
          });

          // Store last payment details
          lastPaymentDetails = {
            orderId: orderData.order_id || orderData.RefNo,
            amount: chargeAmount,
            currency: 'USD',
            paymentDate: new Date().toISOString(),
            status: 'SUCCESS',
            method: paymentMethodDetails.card_type || paymentMethodDetails.Type || 'CARD',
            environment: 'SANDBOX',
          };

          console.log(`Payment method added: ${paymentMethods[0].cardType} ending in ${paymentMethods[0].last4}`);
        }

        // Save payment to payment history table
        const paymentHistoryId = uuidv4();
        const paymentHistoryRecord = {
          paymentId: paymentHistoryId,
          workspaceId: workspaceId,
          billingId: billingID,
          paidByAccountCredits: false,
          planId: planID,
          paidOn: timestamp,
          paidBy: paymentMethods[0].cardType.toLowerCase(),
          last4: paymentMethods[0].last4,
          amount: chargeAmount,
          billingName: "WorkSpace",
          userId: userId,
          createdAt: timestamp,
          status: "success"
        };

        const paymentHistoryParams = {
          TableName: PAYMENT_HISTORY_TABLE,
          Item: paymentHistoryRecord,
        };

        await dynamoDbClient.send(new PutCommand(paymentHistoryParams));
        console.log(`Payment history record created: ${paymentHistoryId} for amount $${chargeAmount}`);
      } catch (paymentError: any) {
        console.error('2checkout payment failed:', paymentError.response?.data || paymentError.message);
        return res.status(402).json({
          error: 'Payment processing failed',
          message: paymentError.response?.data?.message || 'Unable to process payment via 2checkout',
          details: paymentError.response?.data || paymentError.message,
        });
      }
    }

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
      availableCredits: 0,
      accountCredits: false,
      monthToDateCost: 0,
      workspaceBilling: {
        billingId: billingID,
        planId: planID,
        billingDate: autoBillingDate,
        nextBillingDate: nextBillingDate.toISOString(),
        isAnnual,
        lastPayment: lastPaymentDetails,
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
