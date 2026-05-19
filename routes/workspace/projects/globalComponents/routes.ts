import { Router } from "express";
import { addGlobalComponent, updateGlobalComponent, deleteGlobalComponent, getGlobalComponents } from "./handler";

const router = Router({ mergeParams: true });

// GET /projects/:projectId/global-components - Get all global components
router.get("/", getGlobalComponents);

// POST /projects/:projectId/global-components - Add a global component
router.post("/", addGlobalComponent);

// PUT /projects/:projectId/global-components/:componentId - Update a global component
router.put("/:componentId", updateGlobalComponent);

// DELETE /projects/:projectId/global-components/:componentId - Delete a global component
router.delete("/:componentId", deleteGlobalComponent);

export default router;
