import { Router } from 'express';
import { signup } from './signup';
import { login } from './login';
import { verifyToken } from './verify';
import { getAllUsers } from './getAllUsers';
import { getUserById } from './getUserById';
import { updateUser } from './updateUser';
import { deleteUser } from './deleteUser';
import { googleAuth } from './googleAuth';
import { authenticateToken } from '../../shared/middleware/auth';

const router = Router();

// POST /auth/signup - Create new user
router.post('/signup', signup);

// POST /auth/login - User login
router.post('/login', login);

// POST /auth/google - Google authentication (signup/login)
router.post('/google', googleAuth);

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

export default router;