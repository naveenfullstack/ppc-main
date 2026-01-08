import { Router } from 'express';
import { addDnsRecord } from './addDns';
import { getDnsRecords } from './getDns';
import { removeDnsRecord } from './removeDns';
import { authenticateToken } from '../../../shared/middleware/auth';

const router = Router();

router.post('/:workspaceId/:zoneId', authenticateToken , addDnsRecord);
router.get('/:workspaceId/:zoneId', authenticateToken , getDnsRecords);
router.delete('/:workspaceId/:zoneId/:dnsRecordId', authenticateToken , removeDnsRecord);

export default router;
