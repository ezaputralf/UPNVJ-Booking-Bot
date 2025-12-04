// src/services/reminder_surat.js

import prisma from '../config/db.js';
import axios from 'axios';
import { validateKAKDeadline } from "../rules/validation_rules.js";


/**
 * Mengecek peminjaman yang belum upload surat setelah 4 hari,
 * lalu kirim reminder ke peminjam.
 */
export async function checkSuratReminder() {
  const now = new Date();
  const reminderThreshold = new Date(now);
  reminderThreshold.setDate(reminderThreshold.getDate() - 4);

  const peminjaman = await prisma.peminjaman.findMany({
    where: {
      status: 'PENDING',
      tgl_pengajuan: { lte: reminderThreshold },
      kak_id: null
    },
    include: {
      user: true,
      sarpras: true
    }
  });

  for (const item of peminjaman) {
    const message = `🔔 *Reminder Surat Peminjaman*\n\n` +
      `Peminjaman Anda untuk sarpras *${item.sarpras.nama_sarpras}* ` +
      `pada *${new Date(item.tgl_pinjam).toLocaleDateString('id-ID')}* ` +
      `belum disertai surat.\n\n` +
      `Jika tidak dikirim dalam 3 hari, sistem akan membatalkan peminjaman ini otomatis.`;

    await sendReminder(item.user.telegram_id, message);
  }
}

/**
 * Mengirim reminder ke user via Bot API Telegram langsung
 * @param {number|string} chatId 
 * @param {string} message 
 */
async function sendReminder(chatId, message) {
  try {
    await axios.post(`https://api.telegram.org/bot${process.env.BOT_TOKEN}/sendMessage`, {
      chat_id: chatId.toString(),
      text: message,
      parse_mode: 'Markdown'
    });
  } catch (error) {
    console.error('[Surat Reminder] ❌ Gagal kirim reminder:', error.message);
  }
}