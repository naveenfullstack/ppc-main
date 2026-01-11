import express from "express";
import websiteRoutes from "./routes";

const router = express.Router();

// Mount website routes
router.use("/", websiteRoutes);

export default router;
