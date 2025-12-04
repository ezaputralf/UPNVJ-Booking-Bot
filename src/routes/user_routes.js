import { Router } from 'express';
import { createUser, getAllUsers, getUserById, updateUser, deleteUser, verifyUser } from '../controllers/user/user_controller.js';

const router = Router();

/**
 * Verifikasi user
 * POST /users/verify
 */
router.post('/verify', verifyUser);

/**
 * CRUD user
 */
router.post('/', createUser);
router.get('/', getAllUsers);
router.get('/:id', getUserById);
router.put('/:id', updateUser);
router.delete('/:id', deleteUser);

export default router;