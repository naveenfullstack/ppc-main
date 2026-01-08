import { Router } from 'express';
import domainRoutes from './routes';
import dnsRoutes from './dns/handler';

const router = Router();

router.use('/', domainRoutes);
router.use('/dns', dnsRoutes);

export default router;
