// src/routes/admin_routes.js
import express from "express";
import {
  getPendingPeminjaman,
  approvePeminjaman,
  rejectPeminjaman,
  getMessage,
  updateMessage
} from "../controllers/admin_controller.js";
import { remindSuratBelumDikirim } from '../services/notifikasi_service.js';

const router = express.Router();

// Routes untuk peminjaman
router.get("/pending", getPendingPeminjaman);
router.put("/approve/:id", approvePeminjaman);
router.put("/reject/:id", rejectPeminjaman);

// Routes untuk pengelolaan pesan (peraturan & bantuan)
// Contoh: GET /admin/messages/peraturanPeminjaman
router.get("/messages/:category", getMessage);
router.put("/messages/:category", updateMessage);

router.get('/remind-surat', async (req, res) => {
  try {
    await remindSuratBelumDikirim();
    res.json({ success: true, message: 'Notifikasi reminder terkirim.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: 'Gagal mengirim reminder.' });
  }
});

export default router;