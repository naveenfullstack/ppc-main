import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { UpdateWorkspaceInput } from "../../shared/types/workspaceTypes";
import { invalidateWorkspaceCache } from "../../shared/utils/cache";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE || "";

export const updateWorkspace = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId; // Set by auth middleware
        const { id } = req.params;

        if (!userId) {
            return res.status(401).json({ error: "Unauthorized - userId not found" });
        }

        if (!id) {
            return res.status(400).json({ error: "Workspace ID is required" });
        }

        // Check if workspace exists and belongs to the user
        const getParams = {
            TableName: WORKSPACE_TABLE,
            Key: { workspaceId: id },
        };

        const existingWorkspace = await dynamoDbClient.send(new GetCommand(getParams));

        if (!existingWorkspace.Item) {
            return res.status(404).json({ error: "Workspace not found" });
        }

        // Check if user is a super admin of this workspace
        const superAdmins = existingWorkspace.Item.superAdmins || [];
        if (!superAdmins.includes(userId)) {
            return res.status(403).json({ error: "Forbidden - You don't have permission to update this workspace" });
        }

        const updateData: UpdateWorkspaceInput = req.body;

        // Build update expression dynamically
        const updateExpressions: string[] = [];
        const expressionAttributeNames: Record<string, string> = {};
        const expressionAttributeValues: Record<string, any> = {};

        const allowedFields = [
            "assetId",
            "companyName",
            "billingDate",
            "billingID",
            "planID",
            "superAdmins",
            "s3Url",
        ];

        let index = 0;
        for (const [key, value] of Object.entries(updateData)) {
            if (allowedFields.includes(key) && value !== undefined) {
                const attrName = `#attr${index}`;
                const attrValue = `:val${index}`;
                updateExpressions.push(`${attrName} = ${attrValue}`);
                expressionAttributeNames[attrName] = key;
                expressionAttributeValues[attrValue] = value;
                index++;
            }
        }

        if (updateExpressions.length === 0) {
            return res.status(400).json({ error: "No valid fields to update" });
        }

        // Always update the updatedAt timestamp
        updateExpressions.push(`#updatedAt = :updatedAt`);
        expressionAttributeNames["#updatedAt"] = "updatedAt";
        expressionAttributeValues[":updatedAt"] = new Date().toISOString();

        const updateParams = {
            TableName: WORKSPACE_TABLE,
            Key: { workspaceId: id },
            UpdateExpression: `SET ${updateExpressions.join(", ")}`,
            ExpressionAttributeNames: expressionAttributeNames,
            ExpressionAttributeValues: expressionAttributeValues,
            ReturnValues: "ALL_NEW" as const,
        };

        const result = await dynamoDbClient.send(new UpdateCommand(updateParams));

        // Invalidate cache after workspace update
        const updatedSuperAdmins = result.Attributes?.superAdmins || superAdmins;
        invalidateWorkspaceCache(id, updatedSuperAdmins);

        return res.status(200).json({
            message: "Workspace updated successfully",
            workspace: result.Attributes,
        });
    } catch (error) {
        console.error("Error updating workspace:", error);
        return res.status(500).json({
            error: "Could not update workspace",
            details: error instanceof Error ? error.message : "Unknown error",
        });
    }
};
