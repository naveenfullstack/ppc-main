import { Router } from "express";
import { addFunction, updateFunction, deleteFunction, getFunctions } from "./handler";

const router = Router({ mergeParams: true });

// GET /projects/:projectId/stages/:stageId/pages/:pageId/functions - Get all functions
router.get("/", getFunctions);

// POST /projects/:projectId/stages/:stageId/pages/:pageId/functions - Add a function
router.post("/", addFunction);

// PUT /projects/:projectId/stages/:stageId/pages/:pageId/functions/:functionId - Update a function
router.put("/:functionId", updateFunction);

// DELETE /projects/:projectId/stages/:stageId/pages/:pageId/functions/:functionId - Delete a function
router.delete("/:functionId", deleteFunction);

export default router;
