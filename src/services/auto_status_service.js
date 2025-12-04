// src/services/auto_status_service.js

import prisma from "../config/db.js";

/**
 * Mengecek semua peminjaman yang tanggal pinjamnya sudah lewat,
 * dan statusnya masih PENDING atau APPROVED → set status_akhir = "SELESAI"
 */
export async function autoSetStatusSelesai() {
  const now = new Date();
  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);

  try {
    const toUpdate = await prisma.peminjaman.findMany({
      where: {
        tgl_pinjam: { lt: now },
        status: { in: ["PENDING", "APPROVED"] },
        status_akhir: null
      }
    });

    for (const peminjaman of toUpdate) {
      await prisma.peminjaman.update({
        where: { peminjaman_id: peminjaman.peminjaman_id },
        data: { status_akhir: "SELESAI" }
      });
      console.log(`[AutoStatus] ID ${peminjaman.peminjaman_id} otomatis diselesaikan.`);
    }
  } catch (error) {
    console.error("[AutoStatus Error]:", error);
  }
}
