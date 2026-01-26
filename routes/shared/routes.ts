import { Router } from "express";
import { getAssetById, getAllAssets } from "./getAssestUrl";
import { sendOtp } from "./sendOtp";
import { verifyOtp } from "./verifyOtp";

const router = Router();

// GET /main/shared/assets - Get all assets (with optional filters)
router.get("/assets", getAllAssets);

// GET /main/shared/assets/:id - Get asset by ID
router.get("/assets/:id", getAssetById);

// POST /main/shared/send-otp - Send OTP to user email
router.post("/send-otp", sendOtp);

// POST /main/shared/verify-otp - Verify OTP and return JWT token
router.post("/verify-otp", verifyOtp);

export default router;
