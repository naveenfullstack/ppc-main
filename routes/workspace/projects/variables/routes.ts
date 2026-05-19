import { Router } from "express";
import { addVariable, updateVariable, deleteVariable, getVariables } from "./handler";

const router = Router({ mergeParams: true });

// GET /projects/:projectId/stages/:stageId/pages/:pageId/variables - Get all variables
router.get("/", getVariables);

// POST /projects/:projectId/stages/:stageId/pages/:pageId/variables - Add a variable
router.post("/", addVariable);

// PUT /projects/:projectId/stages/:stageId/pages/:pageId/variables/:variableId - Update a variable
router.put("/:variableId", updateVariable);

// DELETE /projects/:projectId/stages/:stageId/pages/:pageId/variables/:variableId - Delete a variable
router.delete("/:variableId", deleteVariable);

export default router;
