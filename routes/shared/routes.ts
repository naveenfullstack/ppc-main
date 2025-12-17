import { Router } from "express";
import { getAssetById, getAllAssets } from "./getAssestUrl";

const router = Router();

// GET /main/shared/assets - Get all assets (with optional filters)
router.get("/assets", getAllAssets);

// GET /main/shared/assets/:id - Get asset by ID
router.get("/assets/:id", getAssetById);

export default router;
