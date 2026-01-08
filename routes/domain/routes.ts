import { Router } from 'express';
import { addDomain } from './addDomains';
import { removeDomain } from './removeDomains';
import { getDomainStatus } from './domainStatus';
import { validateWorkspaceAccess } from '../../shared/middleware/workspaceAuth';

const router = Router();

router.post('/add', validateWorkspaceAccess, addDomain);
router.delete('/remove/:workspaceId/:zoneId', validateWorkspaceAccess, removeDomain);
router.post('/status', validateWorkspaceAccess, getDomainStatus);

export default router;
