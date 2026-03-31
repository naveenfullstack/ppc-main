import { Router } from "express";
import emailRoutes from "./routes";

const router = Router();

router.use("/", emailRoutes);

export default router;