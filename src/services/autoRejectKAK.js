// src/services/autoRejectKAK.js

import prisma from '../config/db.js';
import { StatusPeminjaman } from '@prisma/client';
import { sendMessageToUser } from '../services/notifikasi_service.js';

export async function autoRejectKAK() {
  const batasMenit = 1;
  const now = new Date();

  try {
    const expiredLoans = await prisma.peminjaman.findMany({
      where: {
        status: StatusPeminjaman.PENDING,
        status_akhir: null,
        dokumen: {
          none: {
            jenis: 'KAK'
          }
        },
        tgl_pengajuan: {
          lt: new Date(now.getTime() - batasMenit * 60 * 1000)
        }
      },
      include: {
        user: true
      }
    });

    for (const pinjam of expiredLoans) {
      await prisma.peminjaman.update({
        where: { peminjaman_id: pinjam.peminjaman_id },
        data: {
          status: StatusPeminjaman.DITOLAK,
          status_akhir: 'DIBATALKAN',
          evaluasi_admin: "Peminjaman otomatis ditolak karena tidak mengunggah KAK dalam 7 hari.",
        }
      });

      await sendMessageToUser(
        pinjam.user.telegram_id,
        `❌ *Peminjaman Ditolak Otomatis*\n\n` +
        `Permohonan Anda pada ${pinjam.tgl_pinjam.toISOString().split('T')[0]} ditolak otomatis ` +
        `karena tidak mengunggah dokumen KAK dalam waktu 7 hari sejak pengajuan.`
      );

      console.log(`⛔ Auto-Rejected ID: ${pinjam.peminjaman_id}`);
    }
  } catch (err) {
    console.error("❌ Error saat autoRejectKAK:", err);
  }
}
