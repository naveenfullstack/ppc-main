import express from "express";
import sharedRoutes from "./routes";

const router = express.Router();

// Mount shared routes
router.use("/", sharedRoutes);

export default router;
