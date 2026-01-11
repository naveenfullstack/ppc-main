import express from "express";
import workspaceRoutes from "./routes";
import domainRoutes from "./domain/handler";

const router = express.Router();

// Mount workspace routes
router.use("/", workspaceRoutes);

// Mount domain routes
router.use("/", domainRoutes);

export default router;
