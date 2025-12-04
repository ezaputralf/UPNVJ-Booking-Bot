// src/routes/alat_routes.js

import express from 'express';
import {
  getAllAlat,
  getAlatById,
  createAlat,
  updateAlat,
  deleteAlat,
  getAlatTersediaByTanggal
} from '../controllers/sarpras/alat_controller.js';

const router = express.Router();

router.get('/', getAllAlat);           // GET /alat
router.get('/:id', getAlatById);       // GET /alat/:id
router.post('/', createAlat);          // POST /alat
router.put('/:id', updateAlat);        // PUT /alat/:id
router.delete('/:id', deleteAlat);     // DELETE /alat/:id


router.get("/tersedia/:tanggal", getAlatTersediaByTanggal);

export default router;