import { Router } from "express";
import { createWorkspace } from "./createWorkspace";
import { updateWorkspace } from "./updateWorkspace";
import { deleteWorkspace } from "./deleteWorkspace";
import { getUserWorkspaces, getWorkspaceById } from "./usersWorkspaces";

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

export default router;
