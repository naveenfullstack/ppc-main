import { Router } from "express";
import { getSeoData } from "./getSeoData";
import { getOverallSeo } from "./overAllSeo";
import { addSeo } from "./addSeo";
import { deleteSeo } from "./deleteSeo";
import { authenticateToken } from "../../../shared/middleware/auth";

const router = Router();

// POST /seo/analyze - Analyze SEO data for a given URL (detailed)
router.post("/analyze", authenticateToken, getSeoData);

// POST /seo/overall - Analyze multiple URLs with simplified data
router.post("/overall", authenticateToken, getOverallSeo);

// POST /:workspaceId/websites/:websiteId/seo - Add SEO path to a website
router.post("/:workspaceId/:websiteId", authenticateToken, addSeo);

// DELETE /:workspaceId/websites/:websiteId/seo/:seoId - Remove SEO path from a website
router.delete("/:workspaceId/:websiteId/:seoId", authenticateToken, deleteSeo);

export default router;