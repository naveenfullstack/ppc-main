import express from "express";
import deploymentRoutes from "./routes";

const router = express.Router();

// Mount workspace routes
router.use("/", deploymentRoutes);

export default router;
