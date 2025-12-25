import { Router } from "express";
import earlyAccessRoutes from "./routes";

const router = Router();

router.use("/", earlyAccessRoutes);

export default router;