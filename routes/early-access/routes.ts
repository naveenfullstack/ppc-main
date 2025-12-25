import { Router } from "express";
import { addEmail } from "./addEmail";
import { getCount } from "./getCount";

const router = Router();

// POST /main/early-access - Add email to early access list
router.post("/", addEmail);

// GET /main/early-access - Get count of emails in database
router.get("/", getCount);

export default router;