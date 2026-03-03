import express from "express";
import workspaceRoutes from "./routes";
import domainRoutes from "./domain/handler";
import deploymentRoutes from "./deployment/handler";

const router = express.Router();

// Mount workspace routes
router.use("/", workspaceRoutes);

// Mount domain routes
router.use("/", domainRoutes);

// Mount deployment routes
router.use("/deployment", deploymentRoutes);

export default router;
