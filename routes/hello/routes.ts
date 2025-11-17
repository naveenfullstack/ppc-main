import { Router } from 'express';
import { HelloController } from './controller';

const router = Router();
const helloController = new HelloController();

// GET /hello - Test endpoint
router.get('/', (req, res) => helloController.getHello(req, res));

// GET /hello/users - Get all users
router.get('/users', (req, res) => helloController.getAllUsers(req, res));

// POST /hello/users - Create a new user
router.post('/users', (req, res) => helloController.createUser(req, res));

export default router;
