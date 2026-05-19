import { Router } from "express";
import { createWorkspace } from "./createWorkspace";
import { updateWorkspace } from "./updateWorkspace";
import { deleteWorkspace } from "./deleteWorkspace";
import { getUserWorkspaces, getWorkspaceById } from "./usersWorkspaces";
import websiteRoutes from "./website/handler";
import workRequestRoutes from "./workRequests/routes";
import seoRoutes from "./seo/handler";
import { authenticateToken } from "../../shared/middleware/auth";
import projectRoutes from "./projects/handler";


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
router.use("/", websiteRoutes);

// Work request routes
router.use("/work-requests", workRequestRoutes);

// SEO routes
router.use("/seo", seoRoutes);

// Project routes
router.use("/projects",authenticateToken, projectRoutes);

export default router;
