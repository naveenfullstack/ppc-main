import { Router } from "express";
import { createAmplifyApp, redeployAmplifyApp, getDeploymentStatus } from "./deploy";
import { authenticateToken } from "../../../shared/middleware/auth";

const router = Router();

// POST /workspace/deployment/create - Create Amplify app and deploy from S3 URL
router.post("/create", authenticateToken, createAmplifyApp);

// POST /workspace/deployment/redeploy - Redeploy existing Amplify app with S3 URL
router.post("/redeploy", authenticateToken, redeployAmplifyApp);

// GET /workspace/deployment/status/:appId/:branchName - Get deployment status
router.get("/status/:appId/:branchName", authenticateToken, getDeploymentStatus);

export default router;
