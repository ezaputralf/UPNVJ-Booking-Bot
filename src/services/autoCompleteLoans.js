import prisma from '../config/db.js';
import { sendMessageToUser } from '../services/notifikasi_service.js';

export async function autoCompleteLoans() {
  const now = new Date();

  const selesaiList = await prisma.peminjaman.findMany({
    where: {
      status: 'APPROVED',
      status_akhir: null,
      jam_selesai: {
        lt: now // jam_selesai sudah lewat sekarang
      }
    },
    include: { user: true }
  });

  for (const loan of selesaiList) {
    await prisma.peminjaman.update({
      where: { peminjaman_id: loan.peminjaman_id },
      data: {
        status_akhir: 'SELESAI',
        updatedAt: new Date()
      }
    });

    await sendMessageToUser(
      loan.user.telegram_id,
      `📌 *Status Peminjaman Selesai*\n\nPeminjaman Anda pada *${loan.tgl_pinjam.toLocaleDateString('id-ID')}* telah *berakhir* dan statusnya kini ditandai sebagai *SELESAI*. Terima kasih telah menggunakan layanan ini.`
    );

    console.log(`✅ Peminjaman ${loan.peminjaman_id} ditandai selesai.`);
  }

  if (selesaiList.length === 0) {
    console.log("⏳ Tidak ada peminjaman yang perlu ditandai selesai.");
  }
}