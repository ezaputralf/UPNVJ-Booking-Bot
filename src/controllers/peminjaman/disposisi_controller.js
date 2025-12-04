// src/controllers/peminjaman/disposisi_controller.js

import prisma from '../../config/db.js';
import pkg from '@prisma/client';
import { customReplacer } from '../../utils/jsonUtils.js';
import dotenv from 'dotenv';
dotenv.config();

const { StatusPeminjaman } = pkg;

/**
 * Upload surat disposisi untuk peminjaman.
 * Juga mengupdate status peminjaman menjadi APPROVED.
 */
export async function uploadDisposisi(req, res, bot) {
  try {
    const { peminjaman_id } = req.body;
    const file = req.file;
    console.log("📦 Form fields:", req.body);
    console.log("📎 Uploaded file:", req.file);

    if (!peminjaman_id) {
      return res.status(400).json({ success: false, error: 'peminjaman_id wajib disediakan.' });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, error: 'File tidak ditemukan.' });
    }

    // Update status peminjaman ke APPROVED
    const peminjaman = await prisma.peminjaman.update({
      where: { peminjaman_id: Number(peminjaman_id) },
      data: { status: StatusPeminjaman.APPROVED },
      include: { user: true, sarpras: true }
    });

    // Simpan atau update dokumen disposisi
    const existing = await prisma.dokumenPeminjaman.findFirst({
      where: {
        peminjaman_id: Number(peminjaman_id),
        jenis: JenisDokumen.SURAT_DISPOSISI
      }
    });

    let disposisiRecord;
    if (existing) {
      disposisiRecord = await prisma.dokumenPeminjaman.update({
        where: { id: existing.id },
        data: {
          file_path: req.file.filename,
          tanggal_upload: new Date()
        }
      });
    } else {
      disposisiRecord = await prisma.dokumenPeminjaman.create({
        data: {
          peminjaman_id: Number(peminjaman_id),
          jenis: JenisDokumen.SURAT_DISPOSISI,
          file_path: req.file.filename,
          tanggal_upload: new Date()
        }
      });
    }

    // Kirim notifikasi ke Telegram user
    const baseUrl = process.env.BASE_URL || 'http://localhost:3000';
    const disposisiUrl = `${baseUrl}/uploads/disposisi/${req.file.filename}`;

    const message =
      `<b>✅ Surat Disposisi</b>\n` +
      `——————————————\n` +
      `<b>ID Peminjaman:</b> ${peminjaman.peminjaman_id}\n` +
      `<b>Resource:</b> ${peminjaman.sarpras.nama_sarpras}\n` +
      `<b>Tanggal:</b> ${new Date(peminjaman.tgl_pinjam).toLocaleDateString('id-ID')}\n` +
      `<b>Waktu:</b> ${new Date(peminjaman.jam_mulai).toLocaleTimeString('id-ID')} - ${new Date(peminjaman.jam_selesai).toLocaleTimeString('id-ID')}\n\n` +
      `<b>Link Surat:</b>\n${disposisiUrl}`;

    await bot.telegram.sendMessage(
      peminjaman.user.telegram_id.toString(),
      message,
      { parse_mode: "HTML" }
    );

    const safe = JSON.parse(JSON.stringify(disposisiRecord, customReplacer));
    return res.json({ success: true, data: safe });

  } catch (error) {
    console.error("Error uploadDisposisi:", error);
    return res.status(500).json({ success: false, error: "Gagal mengupload surat disposisi." });
  }
}