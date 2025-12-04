// src/controllers/peminjaman/peminjaman_controller.js

import prisma from '../../config/db.js';
import pkg from '@prisma/client';
import { parseDateTime, formatTime, toDateOnlyUTC } from '../../utils/dateUtils.js';
import { customReplacer } from '../../utils/jsonUtils.js';
import { sendMessageToUser, sendNotifToAdmins } from '../../services/notifikasi_service.js';
import {
  validateTanggalBooking,
  validateWaktuPeminjaman,
  detectConflictType,
  applyCancellationRules,
  validateJumlahAlatInput
} from "../../rules/validation_rules.js";

import dotenv from 'dotenv';

dotenv.config();
const { StatusPeminjaman, StatusDokumen, StatusAkhir } = pkg;

/* ========================================================================
   FUNGSI-FUNGSI PEMINJAMAN
======================================================================== */

/**
 * Cek ketersediaan sarpras untuk waktu yang diminta.
 */
export async function checkSarprasAvailability(sarprasId, requestedStart, requestedEnd) {
  const conflicts = await prisma.peminjaman.findMany({
    where: {
      sarpras_id: Number(sarprasId),
      status: { in: ['PENDING', 'APPROVED'] },
      status_akhir: null,
      OR: [
        {
          jam_mulai: { lte: requestedStart },
          jam_selesai: { gte: requestedStart }
        },
        {
          jam_mulai: { lte: requestedEnd },
          jam_selesai: { gte: requestedEnd }
        },
        {
          jam_mulai: { gte: requestedStart },
          jam_selesai: { lte: requestedEnd }
        }
      ]
    },
    select: {
      tgl_pinjam: true,
      jam_mulai: true,
      jam_selesai: true,
      status: true
    }
  });

  return {
    available: conflicts.length === 0,
    bookings: conflicts
  };
}

/**
 * API endpoint untuk mengecek ketersediaan sarpras via query param.
 */
export async function cekKetersediaan(req, res) {
  try {
    const { sarpras_id } = req.params;
    const { tanggal, jam_mulai, jam_selesai } = req.query;

    if (!tanggal || !jam_mulai || !jam_selesai) {
      return res.status(400).json({
        success: false,
        message: 'Parameter wajib: tanggal, jam_mulai, jam_selesai'
      });
    }

    const requestedStart = parseDateTime(tanggal, jam_mulai);
    const requestedEnd = parseDateTime(tanggal, jam_selesai);

    const result = await checkSarprasAvailability(sarpras_id, requestedStart, requestedEnd);

    return res.json({
      success: true,
      available: result.available,
      bookings: result.bookings.map((b) => ({
        tanggal: b.tgl_pinjam.toISOString().split('T')[0],
        jam_mulai: formatTime(b.jam_mulai),
        jam_selesai: formatTime(b.jam_selesai),
        status: b.status
      }))
    });
  } catch (error) {
    console.error('Error cekKetersediaan:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal mengecek ketersediaan'
    });
  }
}

/**
 * Membuat peminjaman baru.
 */
export async function createPeminjaman(req, res) {
  console.time(`SAVE_DB_${req.body.telegram_id}`);
  try {
    const requiredFields = [
      'telegram_id', 'sarpras_id', 'tgl_pinjam', 'jam_mulai',
      'jam_selesai', 'alasan_pinjam', 'detail_organisasi', 'organisasi_id'
    ];
    const missingFields = requiredFields.filter(field => !req.body[field]);
    if (missingFields.length > 0) {
      return res.status(400).json({ error: `Field wajib: ${missingFields.join(', ')}` });
    }

    const user = await prisma.user.findUnique({
      where: { telegram_id: BigInt(req.body.telegram_id) }
    });
    if (!user) return res.status(404).json({ error: 'User tidak terdaftar.' });
    if (!user.verifikasi) return res.status(403).json({ error: 'Akun belum diverifikasi.' });

    // ✅ Validasi waktu
    const errTanggal = validateTanggalBooking(req.body.tgl_pinjam);
    const errWaktu = validateWaktuPeminjaman(req.body.jam_mulai, req.body.jam_selesai);

    if (errTanggal || errWaktu) {
      return res.status(400).json({
        error: errTanggal || errWaktu
      });
    }


    // ✅ Cek bentrok jadwal
    const conflictType = await detectConflictType(
      req.body.sarpras_id,
      req.body.tgl_pinjam,
      req.body.jam_mulai,
      req.body.jam_selesai
    );

    if (conflictType === "APPROVED_BLOCK") {
      return res.status(409).json({ error: "Jadwal sudah disetujui untuk peminjam lain." });
    }
    if (conflictType === "BENTROK" && req.body.status !== StatusPeminjaman.WAITING) {
      return res.status(409).json({ error: "Jadwal sedang diajukan peminjam lain. Silakan masuk antrean (status: WAITING)." });
    }

    const requestedStart = parseDateTime(req.body.tgl_pinjam, req.body.jam_mulai);
    const requestedEnd = parseDateTime(req.body.tgl_pinjam, req.body.jam_selesai);
    const status = req.body.status || StatusPeminjaman.PENDING;

    const newPeminjaman = await prisma.peminjaman.create({
      data: {
        user_id: user.user_id,
        sarpras_id: Number(req.body.sarpras_id),
        adminupnvj_id: req.body.adminupnvj_id ? Number(req.body.adminupnvj_id) : 1,
        organisasi_id: Number(req.body.organisasi_id),
        tgl_pinjam: toDateOnlyUTC(req.body.tgl_pinjam),
        jam_mulai: requestedStart,
        jam_selesai: requestedEnd,
        alasan_pinjam: req.body.alasan_pinjam,
        detail_organisasi: req.body.detail_organisasi,
        status
      },
      include: {
        sarpras: true,
        user: true,
        dokumen: true
      }
    });
    console.timeEnd(`SAVE_DB_${req.body.telegram_id}`);

    await sendNotifToAdmins(
      `📥 <b>Peminjaman Baru</b>\n\n` +
      `<b>Nama:</b> ${user.nama}\n` +
      `<b>Fasilitas:</b> ${newPeminjaman.sarpras.nama_sarpras}\n` +
      `<b>Tanggal:</b> ${new Date(newPeminjaman.tgl_pinjam).toLocaleDateString('id-ID')}\n` +
      `<b>Waktu:</b> ${formatTime(newPeminjaman.jam_mulai)} - ${formatTime(newPeminjaman.jam_selesai)}`
    );

    const safeData = JSON.parse(JSON.stringify(newPeminjaman, customReplacer));
    return res.status(201).json({ success: true, data: safeData });

  } catch (error) {
    console.error('Error createPeminjaman:', error);
    return res.status(500).json({ error: 'Gagal membuat peminjaman', details: error.message });
  }
}

/**
 * Menyimpan alat tambahan untuk peminjaman.
 */
export async function createPeminjamanAlat(req, res) {
  try {
    const { peminjaman_id, alatList } = req.body;

    if (!peminjaman_id || !Array.isArray(alatList)) {
      return res.status(400).json({ success: false, error: "Data tidak lengkap." });
    }

    // Ambil semua alat dari DB sekali saja (efisien)
    const dbAlatList = await prisma.alat.findMany();

    for (const item of alatList) {
      const alat = dbAlatList.find(a => a.id === item.alat_id);
      if (!alat) {
        return res.status(400).json({ success: false, error: `Alat dengan ID ${item.alat_id} tidak ditemukan.` });
      }

      const validasi = validateJumlahAlatInput(item.jumlah, alat.stok_tersedia, 0, alat.nama_alat);
      if (!validasi.valid) {
        return res.status(400).json({ success: false, error: validasi.error });
      }
    }

    // Simpan ke tabel peminjamanAlat
    await prisma.peminjamanAlat.createMany({
      data: alatList.map((item) => ({
        peminjaman_id,
        alat_id: item.alat_id,
        jumlah: item.jumlah,
      })),
    });

    // Kurangi stok tersedia dari tabel alat
    for (const item of alatList) {
      await prisma.alat.update({
        where: { id: item.alat_id },
        data: {
          stok_tersedia: {
            decrement: item.jumlah
          }
        }
      });
    }

    return res.status(201).json({ success: true, message: "Alat tambahan berhasil disimpan." });

  } catch (error) {
    console.error("❌ createPeminjamanAlat:", error);
    return res.status(500).json({ success: false, error: "Gagal menyimpan alat tambahan." });
  }
}

/**
 * Ambil semua data peminjaman.
 */
export async function getAllPeminjaman(req, res) {
  try {
    const peminjaman = await prisma.peminjaman.findMany({
      include: {
        sarpras: true,
        user: true,
        organisasi: true,
        dokumen: true
      },
      orderBy: { tgl_pinjam: 'desc' }
    });

    const safeData = JSON.parse(JSON.stringify(peminjaman, customReplacer));
    return res.json({ success: true, data: safeData }); // ✅ sudah benar

  } catch (error) {
    console.error('Error getAllPeminjaman:', error);
    return res.status(500).json({
      success: false, // ✅ tambahkan ini
      error: 'Gagal mengambil data peminjaman'
    });
  }
}

/**
 * Ambil data peminjaman berdasarkan ID.
 */
export async function getPeminjamanById(req, res) {
  try {
    const peminjaman = await prisma.peminjaman.findUnique({
      where: { peminjaman_id: Number(req.params.id) },
      include: {
        sarpras: true,
        user: true,
        organisasi: true,
        dokumen: true
      }
    });    

    if (!peminjaman) {
      return res.status(404).json({ error: 'Data peminjaman tidak ditemukan.' });
    }

    const safeData = JSON.parse(JSON.stringify(peminjaman, customReplacer));
    return res.json({ success: true, data: safeData });

  } catch (error) {
    console.error('Error getPeminjamanById:', error);
    return res.status(500).json({ error: 'Gagal mengambil data peminjaman.' });
  }
}

/* ========================================================================
   -- Akan lanjut ke updatePeminjaman, cancelPeminjaman, createPembatalan --
======================================================================== */

/**
 * Update status peminjaman (oleh Admin).
 */
export async function updatePeminjaman(req, res) {
  try {
    const { id } = req.params;
    const { status, adminupnvj_id, alasan_batal } = req.body;

    const statusUpper = status?.toUpperCase();
    if (!Object.values(StatusPeminjaman).includes(statusUpper)) {
      return res.status(400).json({ error: "Status peminjaman tidak valid." });
    }

    const peminjaman = await prisma.peminjaman.findUnique({ where: { peminjaman_id: Number(id) } });
    // ❌ Cegah jika ingin APPROVED tapi belum ada dokumen KAK yang valid
    if (statusUpper === StatusPeminjaman.APPROVED) {
      const dokumenKAK = await prisma.dokumenPeminjaman.findFirst({
        where: {
          peminjaman_id: Number(id),
          jenis: "KAK",
          status_dokumen: { notIn: ["REVISI", "DITOLAK"] }
        }
      });

      if (!dokumenKAK) {
        return res.status(400).json({
          error: "❌ Tidak bisa menyetujui. Dokumen KAK belum diunggah atau masih dalam status revisi."
        });
      }
    }

    if (statusUpper && statusUpper !== peminjaman.status && peminjaman.status_akhir === StatusAkhir.SELESAI) {
      return res.status(400).json({ error: "Peminjaman ini sudah ditandai selesai." });
    }    

    const updated = await prisma.peminjaman.update({
      where: { peminjaman_id: Number(id) },
      data: {
        status: statusUpper,
        status_akhir: statusUpper === StatusPeminjaman.SELESAI ? StatusAkhir.SELESAI : undefined,
        adminupnvj_id: adminupnvj_id ? Number(adminupnvj_id) : undefined
      }      
    });

    const updatedFull = await prisma.peminjaman.findUnique({
      where: { peminjaman_id: updated.peminjaman_id },
      include: {
        sarpras: true,
        user: true,
        dokumen: true
      }
    });

    // ✅ PROMOSI ANTREAN
    if ([StatusPeminjaman.DIBATALKAN, StatusPeminjaman.DITOLAK, StatusPeminjaman.SELESAI].includes(statusUpper)) {
      console.log("🛠️ Memanggil promoteWaitingList() setelah update status:", status);

      await promoteWaitingList(
        updatedFull.sarpras_id,
        updatedFull.tgl_pinjam.toISOString().split("T")[0],
        updatedFull.jam_mulai.toTimeString().substring(0, 5),
        updatedFull.jam_selesai.toTimeString().substring(0, 5)
      );
      // ✅ Kembalikan stok alat
      if ([StatusPeminjaman.DIBATALKAN, StatusPeminjaman.DITOLAK, StatusPeminjaman.SELESAI].includes(statusUpper)) {
        await restockAlat(updatedFull.peminjaman_id);
      }

    }

    // ✅ SIMPAN ALASAN PEMBATALAN (opsional)
    if (alasan_batal) {
      await prisma.dokumenPeminjaman.create({
        data: {
          peminjaman_id: updated.peminjaman_id,
          jenis: "PEMBATALAN",
          file_path: alasan_batal,
          tanggal_upload: new Date(),
          status_dokumen: StatusDokumen.VALID
        }
      });
    }

    // ✅ KIRIM NOTIFIKASI JIKA DITOLAK
    // ✅ KIRIM NOTIFIKASI JIKA DITOLAK
  if (statusUpper === StatusPeminjaman.DITOLAK) {
    if (updatedFull.user?.telegram_id && global.bot) {

      // Ambil dokumen pembatalan jika tersedia
      const dokBatal = await prisma.dokumenPeminjaman.findFirst({
        where: {
          peminjaman_id: updatedFull.peminjaman_id,
          jenis: "PEMBATALAN"
        }
      });

      const alasan = alasan_batal || dokBatal?.file_path || "Tidak ada alasan.";

      await global.bot.telegram.sendMessage(
        updatedFull.user.telegram_id.toString(),
        `❌ *Peminjaman Ditolak*\n\n` +
        `🏢 *Fasilitas:* ${updatedFull.sarpras?.nama_sarpras}\n` +
        `📅 *Tanggal:* ${updatedFull.tgl_pinjam.toLocaleDateString("id-ID")}\n` +
        `⏰ *Waktu:* ${formatTime(updatedFull.jam_mulai)} – ${formatTime(updatedFull.jam_selesai)}\n\n` +
        `📝 *Alasan Penolakan:*\n${alasan}`,
        { parse_mode: "Markdown" }
      );
    }
  }

    return res.json({ success: true, data: updatedFull });

  } catch (error) {
    console.error("Error updatePeminjaman:", error);
    return res.status(500).json({ error: "Gagal mengupdate peminjaman." });
  }
}

/**
 * Membatalkan peminjaman oleh user (mengikuti rules 24 jam, dll).
 */ 
export async function cancelPeminjaman(req, res) {
  try {
    const { id } = req.params;
    const { alasan } = req.body;

    // 1) Ambil record peminjaman
    const peminjaman = await prisma.peminjaman.findUnique({
      where: { peminjaman_id: Number(id) }
    });
    if (!peminjaman) {
      return res.status(404).json({ error: 'Peminjaman tidak ditemukan.' });
    }

    // 2) Cek rules pembatalan (misal maksimal 24 jam sebelum tgl_pinjam)
    const ruleResult = applyCancellationRules(peminjaman.tgl_pinjam);
    if (!ruleResult.canCancel) {
      return res.status(400).json({ error: ruleResult.message });
    }

    // 3) Update status peminjaman jadi DIBATALKAN
    await prisma.peminjaman.update({
      where: { peminjaman_id: Number(id) },
      data: { status: StatusPeminjaman.DIBATALKAN }
    });
    // ✅ Kembalikan stok alat
    await restockAlat(peminjaman.peminjaman_id);


    // 4) Simpan dokumen pembatalan ke tabel DokumenPeminjaman
    await prisma.dokumenPeminjaman.create({
      data: {
        peminjaman_id:  peminjaman.peminjaman_id,
        jenis:          'PEMBATALAN',
        file_path:      alasan || "Pembatalan otomatis oleh user",
        tanggal_upload: new Date(),
        status_dokumen: StatusDokumen.VALID
      }
    });

    // 5) Ambil kembali data peminjaman yang sudah di-update
    const updated = await prisma.peminjaman.findUnique({
      where: { peminjaman_id: Number(id) },
      include: {
        user:     true,
        sarpras:  true,
        organisasi: true,
        dokumen:  true
      }
    });

    // 6) Panggil promoteWaitingList untuk promosi antrean
    await promoteWaitingList(
      peminjaman.sarpras_id,
      peminjaman.tgl_pinjam.toISOString().split("T")[0],
      peminjaman.jam_mulai.toTimeString().substring(0, 5),
      peminjaman.jam_selesai.toTimeString().substring(0, 5)
    );

    // 7) Kirim response
    const safeData = JSON.parse(JSON.stringify(updated, customReplacer));
    return res.json({ success: true, data: safeData });

  } catch (error) {
    console.error('Error cancelPeminjaman:', error);
    return res.status(500).json({ error: 'Gagal membatalkan peminjaman.' });
  }
}


/**
 * Mempromosikan peminjaman WAITING menjadi PENDING jika slot kosong
 */
export async function promoteWaitingList(sarprasId, tanggal, jamMulai, jamSelesai) {
  console.log("🚀 promoteWaitingList dipanggil untuk:", { sarprasId, tanggal, jamMulai, jamSelesai });

  const requestedStart = parseDateTime(tanggal, jamMulai);
  const requestedEnd = parseDateTime(tanggal, jamSelesai);
  const dateOnly = toDateOnlyUTC(tanggal);

  // Cek apakah masih ada peminjaman APPROVED yang bentrok
  const approvedConflict = await prisma.peminjaman.findFirst({
    where: {
      sarpras_id: Number(sarprasId),
      status: StatusPeminjaman.APPROVED,
      status_akhir: null,
      OR: [
        { jam_mulai: { lte: requestedStart }, jam_selesai: { gte: requestedStart } },
        { jam_mulai: { lte: requestedEnd }, jam_selesai: { gte: requestedEnd } },
        { jam_mulai: { gte: requestedStart }, jam_selesai: { lte: requestedEnd } }
      ]
    }
  });

  if (approvedConflict) {
    console.log("❌ Masih ada peminjaman APPROVED, tidak bisa promote.");
    return;
  }

  // Ambil antrean pertama yang cocok
  const nextInLine = await prisma.peminjaman.findFirst({
    where: {
      sarpras_id: Number(sarprasId),
      status: StatusPeminjaman.WAITING,
      tgl_pinjam: dateOnly,
      OR: [
        { jam_mulai: { lte: requestedStart }, jam_selesai: { gte: requestedStart } },
        { jam_mulai: { lte: requestedEnd }, jam_selesai: { gte: requestedEnd } },
        { jam_mulai: { gte: requestedStart }, jam_selesai: { lte: requestedEnd } }
      ]
    },  
    orderBy: { peminjaman_id: "asc" },
    include: { user: true, sarpras: true }
  });

  if (!nextInLine) {
    console.log("ℹ️ Tidak ada antrean WAITING yang cocok.");
    return;
  }

  // Promote ke PENDING
  await prisma.peminjaman.update({
    where: { peminjaman_id: nextInLine.peminjaman_id },
    data: { status: StatusPeminjaman.PENDING }
  });

  console.log(`✅ Peminjaman ${nextInLine.peminjaman_id} dipromosikan ke PENDING.`);

  // Kirim notifikasi
  const user = nextInLine.user;
  const sarpras = nextInLine.sarpras;

  if (user?.telegram_id) {
    await sendMessageToUser(user.telegram_id,
      `🔔 *Peminjaman Anda Diproses!*\n\n` +
      `Permintaan peminjaman Anda untuk fasilitas *${sarpras?.nama_sarpras || "Sarpras"}* ` +
      `pada ${tanggal} pukul ${jamMulai}–${jamSelesai} telah dipromosikan dari antrean menjadi *PENDING*.\n\n` +
      `Silakan tunggu persetujuan admin.`
    );
  }
}

// Ambil daftar antrean WAITING berdasarkan sarpras dan tanggal
export async function getAntreanPeminjaman(req, res) {
  try {
    const { sarpras_id, tanggal } = req.query;

    let filter = {
      status: 'WAITING',
      status_akhir: null
    };

    if (sarpras_id) {
      filter.sarpras_id = Number(sarpras_id);
    }

    if (tanggal) {
      filter.tgl_pinjam = new Date(tanggal); // pastikan format tanggal diubah jadi Date
    }

    const waitingList = await prisma.peminjaman.findMany({
      where: filter,
      select: {
        peminjaman_id: true,
        sarpras_id: true,
        tgl_pinjam: true,
        jam_mulai: true,
        jam_selesai: true,
        user_id: true,
        status: true
      },
      orderBy: [
        { jam_mulai: 'asc' },
        { peminjaman_id: 'asc' }
      ]
    });

    return res.json({ success: true, data: waitingList });

  } catch (error) {
    console.error("Error getAntreanPeminjaman:", error);
    return res.status(500).json({ success: false, error: "Gagal mengambil antrean." });
  }
}



/* ========================================================================
   FUNGSI-FUNGSI PEMBATALAN (dokumen pembatalan)
======================================================================== */

/**
 * Membuat record pembatalan baru.
 */
export async function createPembatalan(req, res) {
  try {
    const { peminjaman_id, alasan_batal, tgl_batal } = req.body;
    const id = Number(peminjaman_id);

    if (isNaN(id)) {
      return res.status(400).json({ error: 'peminjaman_id harus berupa angka.' });
    }

    const pembatalanDoc = await prisma.dokumenPeminjaman.create({
      data: {
        peminjaman_id: id,
        jenis: 'PEMBATALAN',
        file_path: alasan_batal,
        tanggal_upload: new Date(tgl_batal),
        status_dokumen: StatusDokumen.VALID
      }
    });

    // Update status peminjaman
    const updated = await prisma.peminjaman.update({
      where: { peminjaman_id: id },
      data: { status: StatusPeminjaman.DIBATALKAN }
    });

    // Panggil promoteWaitingList
    await promoteWaitingList(
      updated.sarpras_id,
      updated.tgl_pinjam.toISOString().split("T")[0],
      updated.jam_mulai.toTimeString().substring(0, 5),
      updated.jam_selesai.toTimeString().substring(0, 5)
    );

    return res.status(201).json({ success: true, data: pembatalanDoc });

  } catch (error) {
    console.error('Error createPembatalan:', error);
    return res.status(500).json({ error: 'Gagal membuat pembatalan.' });
  }
}

/**
 * Mengambil dokumen pembatalan berdasarkan peminjaman_id.
 */
export async function getPembatalanByPeminjaman(req, res) {
  try {
    const { peminjaman_id } = req.params;

    const pembatalan = await prisma.dokumenPeminjaman.findFirst({
      where: {
        peminjaman_id: Number(peminjaman_id),
        jenis: 'PEMBATALAN'
      }
    });

    if (!pembatalan) {
      return res.status(404).json({ error: 'Pembatalan tidak ditemukan.' });
    }

    return res.json({ success: true, data: pembatalan });

  } catch (error) {
    console.error('Error getPembatalanByPeminjaman:', error);
    return res.status(500).json({ error: 'Gagal mengambil data pembatalan.' });
  }
}

/**
 * Update dokumen pembatalan.
 */
export async function updatePembatalan(req, res) {
  try {
    const { peminjaman_id } = req.params;
    const { alasan_batal, tgl_batal } = req.body;

    const existing = await prisma.dokumenPeminjaman.findFirst({
      where: {
        peminjaman_id: Number(peminjaman_id),
        jenis: 'PEMBATALAN'
      }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Pembatalan tidak ditemukan.' });
    }

    const updated = await prisma.dokumenPeminjaman.update({
      where: { id: existing.id },
      data: {
        file_path: alasan_batal ?? existing.file_path,
        tanggal_upload: tgl_batal ? new Date(tgl_batal) : existing.tanggal_upload,
        status_dokumen: StatusDokumen.VALID
      }
    });

    return res.json({ success: true, data: updated });

  } catch (error) {
    console.error('Error updatePembatalan:', error);
    return res.status(500).json({ error: 'Gagal mengupdate pembatalan.' });
  }
}

/**
 * Menghapus dokumen pembatalan.
 */
export async function deletePembatalan(req, res) {
  try {
    const { peminjaman_id } = req.params;

    const existing = await prisma.dokumenPeminjaman.findFirst({
      where: {
        peminjaman_id: Number(peminjaman_id),
        jenis: 'PEMBATALAN'
      }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Pembatalan tidak ditemukan.' });
    }

    await prisma.dokumenPeminjaman.delete({ where: { id: existing.id } });

    return res.json({ success: true, message: 'Pembatalan berhasil dihapus.' });

  } catch (error) {
    console.error('Error deletePembatalan:', error);
    return res.status(500).json({ error: 'Gagal menghapus pembatalan.' });
  }
}

/**
 * Menandai peminjaman sudah selesai (oleh admin).
 */
export async function setPeminjamanSelesai(req, res) {
  try {
    const { id } = req.params;
    const { evaluasi_admin } = req.body;

    const now = new Date();
    const peminjaman = await prisma.peminjaman.findUnique({
      where: { peminjaman_id: Number(id) }
    });

    if (!peminjaman) {
      return res.status(404).json({ error: "Peminjaman tidak ditemukan." });
    }
    
    if (peminjaman.status_akhir === StatusAkhir.SELESAI) {
      return res.status(400).json({ error: "Peminjaman ini sudah ditandai selesai." });
    }    

    if (!peminjaman || new Date(peminjaman.jam_selesai) > now) {
      return res.status(400).json({ error: "Peminjaman belum berakhir, tidak bisa diselesaikan." });
    }

    const updated = await prisma.peminjaman.update({
      where: { peminjaman_id: Number(id) },
      data: {
        status_akhir: StatusAkhir.SELESAI,
        evaluasi_admin: evaluasi_admin || ''
      }
    });
    // ✅ Kembalikan stok alat
    await restockAlat(updated.peminjaman_id);


    await promoteWaitingList(
      updated.sarpras_id,
      updated.tgl_pinjam.toISOString().split("T")[0],
      updated.jam_mulai.toTimeString().substring(0, 5),
      updated.jam_selesai.toTimeString().substring(0, 5)
    );    


    return res.json({ success: true, data: updated });

  } catch (error) {
    console.error('Error setPeminjamanSelesai:', error);
    return res.status(500).json({ error: 'Gagal memperbarui status selesai.' });
  }
}

export async function autoMarkPeminjamanSelesai() {
  const now = new Date();

  const list = await prisma.peminjaman.findMany({
    where: {
      status: 'APPROVED',
      status_akhir: null,
      jam_selesai: { lt: now }
    }
  });

  for (const p of list) {
    await prisma.peminjaman.update({
      where: { peminjaman_id: p.peminjaman_id },
      data: {
        status_akhir: StatusAkhir.SELESAI,
        evaluasi_admin: 'Otomatis ditandai selesai'
      }
    });
    await restockAlat(p.peminjaman_id);
    console.log(`✅ Auto-SELESAI: Peminjaman ${p.peminjaman_id}`);
  }
}


/**
 * Mengambil semua peminjaman berdasarkan telegram_id user
 * Digunakan untuk fitur "Cek Status Peminjaman" di bot
 */
export const getStatusPeminjaman = async (req, res) => {
  try {
    const { telegram_id } = req.params;
    const user = await prisma.user.findUnique({
      where: { telegram_id: BigInt(telegram_id) }
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User tidak ditemukan."
      });
    }

    const peminjamanList = await prisma.peminjaman.findMany({
      where: { user_id: user.user_id },
      include: {
        sarpras: true,
        dokumen: true  // ← ini nama relasi yang benar
      },      
      orderBy: { tgl_pinjam: 'desc' }
    });

    return res.json({
      success: true,
      data: peminjamanList
    });
  } catch (error) {
    console.error("Error getStatusPeminjaman:", error);
    return res.status(500).json({
      success: false,
      message: "Gagal mengambil status peminjaman."
    });
  }
};

export async function restockAlat(peminjaman_id) {
  const alatDipinjam = await prisma.peminjamanAlat.findMany({
    where: { peminjaman_id },
  });

  for (const item of alatDipinjam) {
    await prisma.alat.update({
      where: { id: item.alat_id },
      data: {
        stok_tersedia: {
          increment: item.jumlah
        }
      }
    });
  }

  console.log(`🔁 Stok alat dikembalikan untuk peminjaman ${peminjaman_id}`);
}

