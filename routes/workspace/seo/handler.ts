import express from "express";
import seoRoutes from "./routes";

const router = express.Router();

// Mount SEO routes
router.use("/", seoRoutes);

export default router;
