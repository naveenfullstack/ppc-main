import { Router } from "express";
import { addWebsite } from "./addWebsite";
import { updateWebsite } from "./updateWebsite";
import { deleteWebsite } from "./deleteWebsite";
import { getWebsites } from "./getWebsites";
import { authenticateToken } from "../../../shared/middleware/auth";

const router = Router();

// GET /:workspaceId/websites - Get all websites in a workspace
router.get("/:workspaceId/websites", authenticateToken, getWebsites);

// POST /:workspaceId/websites - Add a website to a workspace
router.post("/:workspaceId/websites", authenticateToken, addWebsite);

// PUT /:workspaceId/websites/:websiteId - Update a website in a workspace
router.put("/:workspaceId/websites/:websiteId", authenticateToken, updateWebsite);

// DELETE /:workspaceId/websites/:websiteId - Delete a website from a workspace
router.delete("/:workspaceId/websites/:websiteId", authenticateToken, deleteWebsite);

export default router;
