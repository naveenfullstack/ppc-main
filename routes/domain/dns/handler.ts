import { Router } from 'express';
import dnsRoutes from './routes';

const router = Router();

router.use('/', dnsRoutes);

export default router;
