import { Router } from 'express';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import {
  createKAK,
  getKAKByPeminjaman,
  updateKAK,
  deleteKAK,
  revisiDokumenKAK
} from '../controllers/peminjaman/kak_controller.js';

const router = Router();

// Buat folder jika belum ada
const uploadDir = path.join(process.cwd(), 'public/uploads/kak');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
  console.log("Folder KAK dibuat:", uploadDir);
}

// Konfigurasi multer
const storage = multer.diskStorage({
  destination: function(req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function(req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + '-' + file.originalname);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 1 * 1024 * 1024 }, // Maksimum 1MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype !== 'application/pdf') {
      return cb(new Error('Hanya file PDF yang diperbolehkan.'));
    }
    cb(null, true);
  }
});

// Rute KAK
router.post('/', upload.single('kakFile'), createKAK);
router.get('/:peminjaman_id', getKAKByPeminjaman);
router.put('/:peminjaman_id', updateKAK);
router.delete('/:peminjaman_id', deleteKAK);


// Endpoint revisi (digunakan oleh admin)
router.put('/revisi/:dokumen_id', revisiDokumenKAK);

export default router;