import { Router } from 'express';
import { addRequest } from './addRequest';
import { getAllRequests } from './getAllRequests';
import { getRequestsByWorkspace } from './getRequestsByWorkspace';
import { updateRequest } from './updateRequest';
import { deleteRequest } from './deleteRequest';
import { addProcess, updateProcess, removeProcess, approveProcess } from './processManagement';
import { getProcesses } from './getProcesses';
import { authenticateToken as adminAuth } from '../../../shared/middleware/adminAuth';
import { authenticateToken as auth } from '../../../shared/middleware/auth';

const router = Router();

// Work Request CRUD operations
router.post('/', auth , addRequest);
router.get('/all', adminAuth, getAllRequests);
router.get('/', auth, getRequestsByWorkspace);
router.put('/:requestId', adminAuth, updateRequest);
router.delete('/:requestId', adminAuth, deleteRequest);

// Process management operations
router.get('/:requestId/process', adminAuth, getProcesses);
router.post('/:requestId/process', adminAuth, addProcess);
router.put('/:requestId/process/:processId', adminAuth, updateProcess);
router.patch('/:requestId/process/:processId/approve', auth, approveProcess);
router.delete('/:requestId/process/:processId', adminAuth, removeProcess);

export default router;
