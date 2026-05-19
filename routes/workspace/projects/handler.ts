import express from "express";
import projectRoutes from "./routes";

const router = express.Router();

// Mount project routes
router.use("/", projectRoutes);

export default router;
