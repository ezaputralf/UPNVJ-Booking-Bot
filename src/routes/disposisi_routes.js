import express from 'express';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import { uploadDisposisi } from '../controllers/peminjaman/disposisi_controller.js';
import bot from '../bot.js';
import { fileFilterRule } from '../rules/validation_rules.js';

const router = express.Router();

// routes/disposisi.js
const uploadDir = path.join(process.cwd(), 'public/uploads/disposisi'); // ✅ Fix folder sesuai URL akses
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });


const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + '-' + file.originalname);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 1 * 1024 * 1024 }, // Max 1MB
  fileFilter: fileFilterRule
});

// Endpoint untuk mengupload surat disposisi
router.post('/', upload.single('disposisiFile'), (req, res) => uploadDisposisi(req, res, bot));

export default router;