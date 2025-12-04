import { Router } from 'express';
import {
  createSarpras,
  getAllSarpras,
  getSarprasDetail,
  getSarprasById,
  updateSarpras,
  deleteSarpras,
} from '../controllers/sarpras/sarpras_api_controller.js';

const router = Router();

/**
 * Mendapatkan detail sarpras (misalnya dengan informasi peminjaman) 
 * GET /sarpras/detail
 */
router.get('/detail', getSarprasDetail);

/**
 * Mendapatkan seluruh data sarpras (dengan optional query min_capacity)
 * GET /sarpras
 */
router.get('/', getAllSarpras);

/**
 * CRUD sarpras
 */
router.post('/', createSarpras);
router.get('/:id', getSarprasById);
router.put('/:id', updateSarpras);
router.delete('/:id', deleteSarpras);

export default router;