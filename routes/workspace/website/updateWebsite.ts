import { Request, Response } from "express";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { invalidateWorkspaceCache } from "../../../shared/utils/cache";

const client = new DynamoDBClient({});
const dynamoDbClient = DynamoDBDocumentClient.from(client);

const WORKSPACE_TABLE = process.env.WORKSPACE_TABLE || "";

export const updateWebsite = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId;
        const { workspaceId, websiteId } = req.params;
        const updateFields = req.body;

        if (!userId) {
            return res.status(401).json({ error: "Unauthorized - userId not found" });
        }

        if (!workspaceId || !websiteId) {
            return res.status(400).json({ error: "Workspace ID and Website ID are required" });
        }

        if (!updateFields || Object.keys(updateFields).length === 0) {
            return res.status(400).json({ error: "No fields provided for update" });
        }

        // Check if workspace exists
        const getParams = {
            TableName: WORKSPACE_TABLE,
            Key: { workspaceId },
        };

        const existingWorkspace = await dynamoDbClient.send(new GetCommand(getParams));

        if (!existingWorkspace.Item) {
            return res.status(404).json({ error: "Workspace not found" });
        }

        // Check if user is a super admin
        const superAdmins = existingWorkspace.Item.superAdmins || [];
        if (!superAdmins.includes(userId)) {
            return res.status(403).json({ error: "Forbidden - You don't have permission to modify this workspace" });
        }

        const currentWebsites = existingWorkspace.Item.websites || [];
        const websiteIndex = currentWebsites.findIndex((w: any) => w.id === websiteId);

        if (websiteIndex === -1) {
            return res.status(404).json({ error: "Website not found in this workspace" });
        }

        const currentWebsite = currentWebsites[websiteIndex];

        // Validate that all fields being updated exist in the current website
        const invalidFields: string[] = [];
        const protectedFields = ['id', 'createdAt']; // Fields that cannot be updated

        for (const field of Object.keys(updateFields)) {
            if (protectedFields.includes(field)) {
                return res.status(400).json({
                    error: `Cannot update protected field: ${field}`,
                    protectedFields
                });
            }
            if (!(field in currentWebsite)) {
                invalidFields.push(field);
            }
        }

        if (invalidFields.length > 0) {
            return res.status(400).json({
                error: "Cannot update non-existent fields",
                invalidFields,
                availableFields: Object.keys(currentWebsite).filter(f => !protectedFields.includes(f))
            });
        }

        // Check for duplicate slug (if slug is being updated)
        if (updateFields.slug && updateFields.slug !== currentWebsite.slug) {
            const slugExists = currentWebsites.some((w: any, index: number) =>
                w.slug === updateFields.slug && index !== websiteIndex
            );
            if (slugExists) {
                return res.status(400).json({ error: "A website with this slug already exists in this workspace" });
            }
        }

        const timestamp = new Date().toISOString();

        // Update website fields - only update provided fields
        const updatedWebsite = {
            ...currentWebsite,
            ...updateFields,
            id: currentWebsite.id, // Ensure id cannot be changed
            createdAt: currentWebsite.createdAt, // Ensure createdAt cannot be changed
            updatedAt: timestamp,
        };

        // Replace the website in array
        const updatedWebsites = [...currentWebsites];
        updatedWebsites[websiteIndex] = updatedWebsite;

        // Update workspace
        const updateParams = {
            TableName: WORKSPACE_TABLE,
            Key: { workspaceId },
            UpdateExpression: "SET websites = :websites, updatedAt = :updatedAt",
            ExpressionAttributeValues: {
                ":websites": updatedWebsites,
                ":updatedAt": timestamp,
            },
            ReturnValues: "ALL_NEW" as const,
        };

        await dynamoDbClient.send(new UpdateCommand(updateParams));

        // Invalidate cache
        invalidateWorkspaceCache(workspaceId, superAdmins);

        return res.status(200).json({
            message: "Website updated successfully",
            website: updatedWebsite,
        });
    } catch (error) {
        console.error("Error updating website:", error);
        return res.status(500).json({
            error: "Could not update website",
            details: error instanceof Error ? error.message : "Unknown error",
        });
    }
};
