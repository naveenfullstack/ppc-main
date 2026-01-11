import { Router } from "express";
import { addDomain } from "./addDomain";
import { removeDomain } from "./removeDomain";
import { editDomain } from "./editDomain";
import { authenticateToken } from "../../../shared/middleware/auth";

const router = Router();

// POST /:workspaceId/websites/:websiteId/domains - Add domain to a website
router.post("/:workspaceId/:websiteId/domains", authenticateToken, addDomain);

// PUT /:workspaceId/websites/:websiteId/domains/:domainId - Edit domain environment
router.put("/:workspaceId/:websiteId/domains/:domainId", authenticateToken, editDomain);

// DELETE /:workspaceId/websites/:websiteId/domains/:domainId - Remove domain from a website
router.delete("/:workspaceId/:websiteId/domains/:domainId", authenticateToken, removeDomain);

export default router;