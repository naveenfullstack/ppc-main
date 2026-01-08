import { Router } from "express";
import { createWorkspace } from "./createWorkspace";
import { updateWorkspace } from "./updateWorkspace";
import { deleteWorkspace } from "./deleteWorkspace";
import { getUserWorkspaces, getWorkspaceById } from "./usersWorkspaces";
import { addWebsite } from "./website/addWebsite";
import { updateWebsite } from "./website/updateWebsite";
import { deleteWebsite } from "./website/deleteWebsite";
import { getWebsites } from "./website/getWebsites";
import workRequestRoutes from "./workRequests/routes";
import domainRoutes from "../domain/handler";
import { authenticateToken } from "../../shared/middleware/auth";


const router = Router();

// POST /auth/workplaces - Create a new workspace
router.post("/", authenticateToken, createWorkspace);

// GET /auth/workplaces - Get all workspaces for the authenticated user
router.get("/", authenticateToken, getUserWorkspaces);

// POST /auth/workplaces/get - Get workspace(s) by ID(s) from request body
router.post("/get", authenticateToken, getWorkspaceById);

// PUT /auth/workplaces/:id - Update a workspace by ID
router.put("/:id", authenticateToken, updateWorkspace);

// DELETE /auth/workplaces/:id - Delete a workspace by ID
router.delete("/:id", authenticateToken, deleteWorkspace);

// Website routes
// GET /auth/workplaces/:workspaceId/websites - Get all websites in a workspace
router.get("/:workspaceId/websites", authenticateToken, getWebsites);

// POST /auth/workplaces/:workspaceId/websites - Add a website to a workspace
router.post("/:workspaceId/websites", authenticateToken, addWebsite);

// PUT /auth/workplaces/:workspaceId/websites/:websiteId - Update a website in a workspace
router.put("/:workspaceId/websites/:websiteId", authenticateToken, updateWebsite);

// DELETE /auth/workplaces/:workspaceId/websites/:websiteId - Delete a website from a workspace
router.delete("/:workspaceId/websites/:websiteId", authenticateToken, deleteWebsite);

// Work request routes
router.use("/work-requests", workRequestRoutes);

// Domain routes
router.use("/", authenticateToken, domainRoutes);

export default router;
