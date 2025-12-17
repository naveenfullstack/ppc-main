import { Router } from "express";
import { uploadAsset, upload } from "./storage/upload";
import { deleteAsset } from "./storage/delete";
import { getAssetById, getAllAssets } from "./storage/getAssestUrl";

const router = Router();

// POST /main/shared/assets - Upload asset (with multer middleware)
router.post("/assets", upload.single("file"), uploadAsset);

// GET /main/shared/assets - Get all assets (with optional filters)
router.get("/assets", getAllAssets);

// GET /main/shared/assets/:id - Get asset by ID
router.get("/assets/:id", getAssetById);

// DELETE /main/shared/assets/:id - Delete asset
router.delete("/assets/:id", deleteAsset);

export default router;
