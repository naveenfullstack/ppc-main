import { Router } from "express";
import { createWorkspace } from "./createWorkspace";
import { updateWorkspace } from "./updateWorkspace";
import { deleteWorkspace } from "./deleteWorkspace";
import { getUserWorkspaces, getWorkspaceById } from "./usersWorkspaces";
import { addWebsite } from "./website/addWebsite";
import { updateWebsite } from "./website/updateWebsite";
import { deleteWebsite } from "./website/deleteWebsite";
import { getWebsites } from "./website/getWebsites";

const router = Router();

// POST /auth/workplaces - Create a new workspace
router.post("/", createWorkspace);

// GET /auth/workplaces - Get all workspaces for the authenticated user
router.get("/", getUserWorkspaces);

// POST /auth/workplaces/get - Get workspace(s) by ID(s) from request body
router.post("/get", getWorkspaceById);

// PUT /auth/workplaces/:id - Update a workspace by ID
router.put("/:id", updateWorkspace);

// DELETE /auth/workplaces/:id - Delete a workspace by ID
router.delete("/:id", deleteWorkspace);

// Website routes
// GET /auth/workplaces/:workspaceId/websites - Get all websites in a workspace
router.get("/:workspaceId/websites", getWebsites);

// POST /auth/workplaces/:workspaceId/websites - Add a website to a workspace
router.post("/:workspaceId/websites", addWebsite);

// PUT /auth/workplaces/:workspaceId/websites/:websiteId - Update a website in a workspace
router.put("/:workspaceId/websites/:websiteId", updateWebsite);

// DELETE /auth/workplaces/:workspaceId/websites/:websiteId - Delete a website from a workspace
router.delete("/:workspaceId/websites/:websiteId", deleteWebsite);

export default router;
