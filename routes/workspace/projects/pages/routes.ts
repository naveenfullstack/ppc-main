import { Router } from "express";
import { addPage, updatePage, deletePage, getPages, getPage } from "./handler";

const router = Router({ mergeParams: true });

// GET /projects/:projectId/stages/:stageId/pages - Get all pages
router.get("/", getPages);

// POST /projects/:projectId/stages/:stageId/pages - Add a page
router.post("/", addPage);

// GET /projects/:projectId/stages/:stageId/pages/:pageId - Get a specific page
router.get("/:pageId", getPage);

// PUT /projects/:projectId/stages/:stageId/pages/:pageId - Update a page
router.put("/:pageId", updatePage);

// DELETE /projects/:projectId/stages/:stageId/pages/:pageId - Delete a page
router.delete("/:pageId", deletePage);

export default router;
