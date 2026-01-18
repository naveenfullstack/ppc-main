import express from "express";
import passwordRoutes from "./routes";

const router = express.Router();

// Mount password routes
router.use("/", passwordRoutes);

export default router;
