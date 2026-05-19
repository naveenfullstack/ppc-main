import { Router } from "express";
import { addStage, updateStage, deleteStage, getStages } from "./handler";

const router = Router({ mergeParams: true });

// GET /projects/:projectId/stages - Get all stages
router.get("/", getStages);

// POST /projects/:projectId/stages - Add a stage
router.post("/", addStage);

// PUT /projects/:projectId/stages/:stageId - Update a stage
router.put("/:stageId", updateStage);

// DELETE /projects/:projectId/stages/:stageId - Delete a stage
router.delete("/:stageId", deleteStage);

export default router;
