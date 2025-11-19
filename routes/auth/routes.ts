import { Router } from 'express';
import { signup } from './signup';
import { login } from './login';
import { verifyToken } from './verify';
import { getAllUsers } from './getAllUsers';
import { getUserById } from './getUserById';
import { updateUser } from './updateUser';
import { deleteUser } from './deleteUser';

const router = Router();

// POST /auth/signup - Create new user
router.post('/signup', signup);

// POST /auth/login - User login
router.post('/login', login);

// GET /auth/users - Get all users
router.get('/users', getAllUsers);

// GET /auth/users/:userId - Get user by ID
router.get('/users/:userId', getUserById);

// PUT /auth/users/:userId - Update user
router.put('/users/:userId', updateUser);

// DELETE /auth/users/:userId - Delete user
router.delete('/users/:userId', deleteUser);

// POST /auth/verify - Verify and extract JWT token
router.post('/verify', verifyToken);

export default router;
