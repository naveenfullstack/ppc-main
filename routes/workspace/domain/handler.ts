import express from "express";
import domainRoutes from "./routes";

const router = express.Router();

// Mount domain routes
router.use("/", domainRoutes);

export default router;
