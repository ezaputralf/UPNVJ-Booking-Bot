// src/services/notifikasi_service.js

import prisma from '../config/db.js';
import axios from 'axios';

import dotenv from 'dotenv';
dotenv.config();

/**
 * Kirim pesan ke semua admin yang sudah punya telegram_id
 * @param {string} message - Pesan dalam format HTML
 */
export async function sendNotifToAdmins(message) {
  try {
    const admins = await prisma.adminUPNVJ.findMany({
      where: { telegram_id: { not: null } }
    });

    for (const admin of admins) {
      if (global.bot?.telegram && admin.telegram_id) {
        await global.bot.telegram.sendMessage(
          admin.telegram_id.toString(),
          message,
          { parse_mode: 'HTML' }
        );
      }
    }
  } catch (error) {
    console.error('❌ Gagal mengirim notifikasi ke admin:', error);
  }
}

export async function sendMessageToUser(telegram_id, message) {
  try {
    await axios.post(`https://api.telegram.org/bot${process.env.BOT_TOKEN}/sendMessage`, {
      chat_id: telegram_id.toString(), // 🟢 FIXED: convert to string
      text: message,
      parse_mode: "Markdown"
    });
  } catch (error) {
    console.error("❌ Gagal kirim notifikasi ke user:", error.response?.data || error.message);
  }
}

/**
 * Reminder otomatis ke admin untuk peminjaman
 * yang belum kirim surat setelah 6 hari.
 */
export async function remindSuratBelumDikirim() {
  const batasWaktu = new Date();
  batasWaktu.setDate(batasWaktu.getDate() - 6);

  const peminjamanTanpaSurat = await prisma.peminjaman.findMany({
    where: {
      tgl_pengajuan: { lt: batasWaktu },
      status: "PENDING",
      dokumenPeminjaman: {
        none: { jenis: "KAK" }
      }
    },
    include: { user: true, sarpras: true }
  });

  for (const pinjam of peminjamanTanpaSurat) {
    await sendNotifToAdmins(
      `⚠️ <b>Reminder Surat Belum Dikirim</b>\n\n` +
      `<b>Nama:</b> ${pinjam.user.nama}\n` +
      `<b>Fasilitas:</b> ${pinjam.sarpras.nama_sarpras}\n` +
      `<b>Tanggal Pinjam:</b> ${new Date(pinjam.tgl_pinjam).toLocaleDateString('id-ID')}\n` +
      `<b>ID Peminjaman:</b> ${pinjam.peminjaman_id}`
    );
  }
}