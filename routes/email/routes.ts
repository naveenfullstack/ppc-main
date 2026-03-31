import { Router } from "express";
import { sendEmail } from "./sendEmail";

const router = Router();

// POST /main/early-access - Add email to early access list
router.post("/send", sendEmail);

export default router;