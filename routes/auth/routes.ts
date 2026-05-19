import { Router } from 'express';
import { signup } from './signup';
import { login } from './login';
import { verifyToken } from './verify';
import { getAllUsers } from './getAllUsers';
import { getUserById } from './getUserById';
import { updateUser } from './updateUser';
import { deleteUser } from './deleteUser';
import { googleAuth } from './googleAuth';
import { forgotPassword } from './forget-password';
import { restPasswordOtp } from './verifyResetOtp';
import { resetPassword } from './resetPassword';
import { twoStepLogin } from './twoStepLogin';
import { getAllTableRecords } from './getAllTableRecords';
import { authenticateToken } from '../../shared/middleware/auth';

const router = Router();

// POST /auth/signup - Create new user
router.post('/signup', signup);

// POST /auth/login - User login
router.post('/login', login);

// POST /auth/two-step-login - Complete two-step authentication login
router.post('/two-step-login', twoStepLogin);

// POST /auth/google - Google authentication (signup/login)
router.post('/google', googleAuth);

// POST /auth/forgot-password - Request password reset OTP
router.post('/forgot-password', forgotPassword);

// POST /auth/verify-reset-otp - Verify OTP and get verified token
router.post('/verify-reset-otp', restPasswordOtp);

// POST /auth/reset-password - Reset password using verified token
router.post('/reset-password', resetPassword);

// GET /auth/users - Get all users (requires authentication)
router.get('/users', getAllUsers);

// GET /auth/user-detail - Get user by ID (requires authentication)
router.get('/user-detail', authenticateToken, getUserById);

// PUT /auth/users - Update user (requires authentication)
router.put('/users', authenticateToken, updateUser);

// DELETE /auth/users - Delete user (requires authentication)
router.delete('/users', authenticateToken, deleteUser);

// POST /auth/verify - Verify and extract JWT token
router.post('/verify', verifyToken);

// POST /auth/get-table-records - Get all records from a specific DynamoDB table
router.post('/get-table-records', getAllTableRecords);

export default router;