import express from 'express';
import {
  createPeminjaman,
  getAllPeminjaman,
  getPeminjamanById,
  updatePeminjaman,
  cancelPeminjaman,
  createPeminjamanAlat,
  setPeminjamanSelesai,
  createPembatalan,
  getPembatalanByPeminjaman,
  updatePembatalan,
  deletePembatalan,
  getStatusPeminjaman,
  getAntreanPeminjaman,
  cekKetersediaan
} from '../controllers/peminjaman/peminjaman_controller.js';


const router = express.Router();

// === ROUTES ===
router.post('/', createPeminjaman);
router.post('/peminjamanalat', createPeminjamanAlat);
router.get('/', getAllPeminjaman);
router.get('/peminjaman/:id', getPeminjamanById);
router.put('/:id', updatePeminjaman);
router.put('/cancel/:id', cancelPeminjaman);
router.put('/selesai/:id', setPeminjamanSelesai);
router.get('/status/:telegram_id', getStatusPeminjaman);
router.get('/cek_ketersediaan/:sarpras_id', cekKetersediaan);
router.get("/antrean", getAntreanPeminjaman);
router.get("/:id", getPeminjamanById);

// === DOKUMEN PEMBATALAN ===
router.post('/pembatalan', createPembatalan);
router.get('/pembatalan/:peminjaman_id', getPembatalanByPeminjaman);
router.put('/pembatalan/:peminjaman_id', updatePembatalan);
router.delete('/pembatalan/:peminjaman_id', deletePembatalan);


export default router;