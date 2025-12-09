import express from "express";
import workspaceRoutes from "./routes";

const router = express.Router();

// Mount workspace routes
router.use("/", workspaceRoutes);

export default router;
