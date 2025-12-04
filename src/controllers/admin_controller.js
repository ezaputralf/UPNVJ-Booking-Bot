// src/controllers/admin_controller.js

import prisma from '../config/db.js';
import dotenv from 'dotenv';
import pkg from '@prisma/client';
const { StatusPeminjaman } = pkg;


dotenv.config();

/* ========================================================================
   HELPER
======================================================================== */

/**
 * Konversi BigInt dan Date menjadi string saat JSON.
 */
function customReplacer(key, value) {
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return value.toISOString();
  return value;
}

/* ========================================================================
   PEMINJAMAN APPROVAL & PENOLAKAN
======================================================================== */

/**
 * Menyetujui peminjaman dan mengirim notifikasi disposisi ke pengguna.
 */
export async function approvePeminjaman(req, res) {
  try {
    const { id } = req.params;

    const updated = await prisma.peminjaman.update({
      where: { peminjaman_id: Number(id) },
      data: { status: "APPROVED" },
      include: { user: true, sarpras: true, disposisi: true }
    });

    if (updated.user?.telegram_id) {
      const telegramId = updated.user.telegram_id.toString();
      const baseUrl = process.env.BASE_URL || 'http://localhost:3000';
      const message = 
`<b>✅ Surat Disposisi</b>
━━━━━━━━━━━━━━━━━━━━
<b>ID Peminjaman:</b> ${updated.peminjaman_id}
<b>Ruangan:</b> ${updated.sarpras.nama_sarpras}
<b>Tanggal:</b> ${new Date(updated.tgl_pinjam).toLocaleDateString("id-ID")}
<b>Waktu:</b> ${new Date(updated.jam_mulai).toLocaleTimeString("id-ID")} - ${new Date(updated.jam_selesai).toLocaleTimeString("id-ID")}
━━━━━━━━━━━━━━━━━━━━
${
  updated.disposisi?.file_path
    ? `Silakan lihat surat disposisi di: <a href="${baseUrl}/uploads/disposisi/${updated.disposisi.file_path}">Disposisi PDF</a>`
    : `File disposisi belum tersedia. Silakan upload melalui dashboard admin.`
}`;

      await global.bot.telegram.sendMessage(telegramId, message, { parse_mode: "HTML" });
    }

    const safeData = JSON.parse(JSON.stringify(updated, customReplacer));
    return res.json({ success: true, data: safeData });

  } catch (error) {
    console.error("Error approvePeminjaman:", error);
    return res.status(500).json({ error: "Gagal menyetujui peminjaman." });
  }
}

/**
 * Menolak peminjaman dan mengirim notifikasi ke pengguna.
 */
export async function rejectPeminjaman(req, res) {
  try {
    const { id } = req.params;
    const { alasan } = req.body;

    const updated = await prisma.peminjaman.update({
      where: { peminjaman_id: Number(id) },
      data: {
        status: StatusPeminjaman.DITOLAK,
      },
      include: { user: true, sarpras: true }
    });

    if (global.bot?.telegram && updated.user?.telegram_id) {
      const telegramId = updated.user.telegram_id.toString();
      const message =
`<b>❌ Peminjaman Ditolak</b>
━━━━━━━━━━━━━━━━━━━━
<b>Ruangan:</b> ${updated.sarpras.nama_sarpras}
<b>Tanggal:</b> ${new Date(updated.tgl_pinjam).toLocaleDateString("id-ID")}
<b>Waktu:</b> ${new Date(updated.jam_mulai).toLocaleTimeString("id-ID")} - ${new Date(updated.jam_selesai).toLocaleTimeString("id-ID")}
━━━━━━━━━━━━━━━━━━━━
<b>Alasan:</b> ${alasan}

Silakan cek /ceksarpras untuk mencari jadwal lain.`;

      await global.bot.telegram.sendMessage(telegramId, message, { parse_mode: "HTML" });
    }

    const safeData = JSON.parse(JSON.stringify(updated, customReplacer));
    return res.json({ success: true, data: safeData });

  } catch (error) {
    console.error("Error rejectPeminjaman:", error);
    return res.status(500).json({ error: "Gagal menolak peminjaman." });
  }
}

/**
 * Mengambil semua peminjaman yang statusnya masih PENDING.
 */
export async function getPendingPeminjaman(req, res) {
  try {
    const pendingList = await prisma.peminjaman.findMany({
      where: { status: "PENDING" },
      include: { user: true, sarpras: true }
    });

    return res.json({ success: true, data: pendingList });

  } catch (error) {
    console.error("Error getPendingPeminjaman:", error);
    return res.status(500).json({ error: "Gagal mengambil daftar peminjaman pending." });
  }
}

/* ========================================================================
   PENGATURAN PESAN (PERATURAN, PANDUAN, DLL)
======================================================================== */

/**
 * Mengambil pesan berdasarkan kategori tertentu.
 */
export async function getMessage(req, res) {
  const { category } = req.params;
  try {
    const message = await prisma.message.findUnique({ where: { category } });
    if (!message) {
      return res.status(404).json({ error: "Message tidak ditemukan." });
    }
    return res.json({ content: message.content });

  } catch (error) {
    console.error("Error getMessage:", error);
    return res.status(500).json({ error: "Gagal mengambil pesan." });
  }
}

/**
 * Memperbarui atau membuat pesan berdasarkan kategori.
 */
export async function updateMessage(req, res) {
  const { category } = req.params;
  const { content } = req.body;
  try {
    const updated = await prisma.message.upsert({
      where: { category },
      update: { content },
      create: { category, content }
    });

    return res.json({ success: true, data: updated });

  } catch (error) {
    console.error("Error updateMessage:", error);
    return res.status(500).json({ error: "Gagal menyimpan pesan." });
  }
}