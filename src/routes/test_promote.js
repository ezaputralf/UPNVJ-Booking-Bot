// src/routes/test_promote.js
import express from 'express';
import { promoteWaitingList } from '../controllers/peminjaman/peminjaman_controller.js';
import { parseDateTime, toDateOnlyUTC } from '../utils/dateUtils.js';
import { PrismaClient, StatusPeminjaman, JenisPeminjam } from '@prisma/client';

const prisma = new PrismaClient();
const router = express.Router();

router.get('/test/promote', async (req, res) => {
  const tanggal = '2025-05-05';
  const jamMulai = '09:00';
  const jamSelesai = '15:00';
  const sarprasId = 1;

  try {
    // User A (APPROVED → DITOLAK)
    const userA = await prisma.user.upsert({
      where: { telegram_id: BigInt(9990012040) },
      update: {},
      create: {
        telegram_id: BigInt(9990012040),
        nama: 'User A',
        verifikasi: true,
        jenis_peminjam: JenisPeminjam.MAHASISWA,
        email: "usera_20250501032040@test.com",
        identitas: '2110511999'
      }
    });

    // User B (WAITING → akan dipromosikan)
    const userB = await prisma.user.upsert({
      where: { telegram_id: BigInt(9990022040) },
      update: {},
      create: {
        telegram_id: BigInt(9990022040),
        nama: 'User B',
        verifikasi: true,
        jenis_peminjam: JenisPeminjam.MAHASISWA,
        email: "userb_20250501032040@test.com",
        identitas: '2110512000'
      }
    });

    // Buat peminjaman A (APPROVED dulu, lalu akan di-reject)
    const pemA = await prisma.peminjaman.create({
      data: {
        user_id: userA.user_id,
        sarpras_id: sarprasId,
        tgl_pinjam: toDateOnlyUTC(tanggal),
        jam_mulai: parseDateTime(tanggal, jamMulai),
        jam_selesai: parseDateTime(tanggal, jamSelesai),
        alasan_pinjam: 'Uji coba A',
        detail_organisasi: 'Dummy Org A',
        status: StatusPeminjaman.APPROVED,
        organisasi_id: 1,
        adminupnvj_id: 1
      }
    });

    // Buat peminjaman B (WAITING)
    const pemB = await prisma.peminjaman.create({
      data: {
        user_id: userB.user_id,
        sarpras_id: sarprasId,
        tgl_pinjam: toDateOnlyUTC(tanggal),
        jam_mulai: parseDateTime(tanggal, jamMulai),
        jam_selesai: parseDateTime(tanggal, jamSelesai),
        alasan_pinjam: 'Uji coba B',
        detail_organisasi: 'Dummy Org B',
        status: StatusPeminjaman.WAITING,
        organisasi_id: 1,
        adminupnvj_id: 1
      }
    });

    // Reject peminjaman A (membuka slot)
    await prisma.peminjaman.update({
      where: { peminjaman_id: pemA.peminjaman_id },
      data: { status: StatusPeminjaman.DITOLAK }
    });

    // Trigger promote
    await promoteWaitingList(sarprasId, tanggal, jamMulai, jamSelesai);

    // Cek status peminjaman B
    const cekB = await prisma.peminjaman.findUnique({
      where: { peminjaman_id: pemB.peminjaman_id }
    });

    res.json({
      success: true,
      statusBaruB: cekB.status,
      catatan: cekB.status === "PENDING" ? "✅ Promosi berhasil!" : "❌ Belum terpromosi."
    });

  } catch (err) {
    console.error("❌ Error test promote:", err);
    res.status(500).json({ error: "Gagal test promote", detail: err.message });
  }
});

export default router;
