import { Router } from "express";
import { addComponent, updateComponent, deleteComponent, getComponents } from "./handler";

const router = Router({ mergeParams: true });

// GET /projects/:projectId/stages/:stageId/pages/:pageId/components - Get all components
router.get("/", getComponents);

// POST /projects/:projectId/stages/:stageId/pages/:pageId/components - Add a component
router.post("/", addComponent);

// PUT /projects/:projectId/stages/:stageId/pages/:pageId/components/:componentIndex - Update a component
router.put("/:componentIndex", updateComponent);

// DELETE /projects/:projectId/stages/:stageId/pages/:pageId/components/:componentIndex - Delete a component
router.delete("/:componentIndex", deleteComponent);

export default router;
