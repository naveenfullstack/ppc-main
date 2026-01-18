import { Router } from "express";
import { createPassword } from "./createPasswords";
import { getAllPasswords, getPasswordsByWorkspace, getPasswordById } from "./getPasswords";
import { updatePassword } from "./updatePasswords";
import { removePassword } from "./removePasswords";
import { authenticateToken } from "../../shared/middleware/auth";
import { validateWorkspaceAccess } from "../../shared/middleware/workspaceAccess";

const router = Router();

// All routes require authentication
router.use(authenticateToken);

// POST /passwords - Create a new password
router.post("/", createPassword);

// GET /passwords - Get all passwords
router.get("/", getAllPasswords);

// GET /passwords/:workspaceId - Get passwords by workspace
router.get("/:workspaceId", validateWorkspaceAccess, getPasswordsByWorkspace);

// GET /passwords/:passwordId - Get password by ID
router.get("/:passwordId", getPasswordById);

// PUT /passwords/:passwordId - Update a password
router.put("/:passwordId", updatePassword);

// DELETE /passwords/:passwordId - Delete a password
router.delete("/:passwordId", removePassword);

export default router;
