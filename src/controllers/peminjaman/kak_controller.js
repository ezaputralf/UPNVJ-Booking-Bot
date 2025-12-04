// src/controllers/peminjaman/kak_controller.js

import prisma from '../../config/db.js';
import pkg from '@prisma/client';
import { userState } from '../../state.js';
import { customReplacer } from '../../utils/jsonUtils.js';

const { StatusDokumen } = pkg;

/**
 * Upload dokumen KAK (pengajuan awal).
 */
export async function createKAK(req, res) {
  try {
    const { peminjaman_id } = req.body;

    if (!req.file) {
      return res.status(400).json({ error: 'File tidak ditemukan.' });
    }
    
    const isRevisi = req.body.revisi === "true"; // ✅ Tambahan
    const existingKAK = await prisma.dokumenPeminjaman.findFirst({
      where: { peminjaman_id: Number(peminjaman_id), jenis: 'KAK' }
    });

    const updateData = {
      file_path: req.file.filename,
      tanggal_upload: new Date(),
      status_dokumen: StatusDokumen.VALID,
      catatan_revisi: null,
      is_revisi: false
    };    

    if (!existingKAK) {
      // Upload pertama kali
      const created = await prisma.dokumenPeminjaman.create({
        data: {
          ...updateData,
          peminjaman_id: Number(peminjaman_id),
          jenis: 'KAK'
        }
      });
      return res.status(201).json({ success: true, data: created });
    } 
    
    if (isRevisi && existingKAK.status_dokumen === StatusDokumen.REVISI) {
      // Upload revisi
      const updated = await prisma.dokumenPeminjaman.update({
        where: { id: existingKAK.id },
        data: updateData
      });
      return res.status(200).json({ success: true, data: updated });
    }

    // Kalau sudah ada dan bukan status revisi
    return res.status(400).json({ error: 'Dokumen KAK sudah ada dan tidak dalam status revisi.' });

  } catch (error) {
    console.error('Error createKAK:', error);
    return res.status(500).json({ error: 'Gagal upload/revisi KAK.' });
  }
}

/**
 * Ambil dokumen KAK berdasarkan ID peminjaman.
 */
export async function getKAKByPeminjaman(req, res) {
  try {
    const { peminjaman_id } = req.params;

    const kak = await prisma.dokumenPeminjaman.findFirst({
      where: {
        peminjaman_id: Number(peminjaman_id),
        jenis: 'KAK'
      }
    });

    if (!kak) return res.status(404).json({ error: 'Dokumen KAK tidak ditemukan.' });

    return res.json({ success: true, data: kak });

  } catch (error) {
    console.error('Error getKAKByPeminjaman:', error);
    return res.status(500).json({ error: 'Gagal mengambil data KAK.' });
  }
}

/**
 * Update dokumen KAK (unggah ulang).
 */
export async function updateKAK(req, res) {
  try {
    const { peminjaman_id } = req.params;

    if (!req.file) {
      return res.status(400).json({ error: 'File revisi tidak ditemukan.' });
    }

    const existing = await prisma.dokumenPeminjaman.findFirst({
      where: {
        peminjaman_id: Number(peminjaman_id),
        jenis: 'KAK'
      }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Dokumen KAK tidak ditemukan.' });
    }

    const updated = await prisma.dokumenPeminjaman.update({
      where: { id: existing.id },
      data: {
        file_path: req.file.filename,
        tanggal_upload: new Date(),
        status_dokumen: StatusDokumen.VALID,
        catatan_revisi: null
      }
    });

    return res.json({ success: true, data: updated });

  } catch (error) {
    console.error('Error updateKAK:', error);
    return res.status(500).json({ error: 'Gagal memperbarui dokumen KAK.' });
  }
}

/**
 * Hapus dokumen KAK.
 */
export async function deleteKAK(req, res) {
  try {
    const { peminjaman_id } = req.params;

    const existing = await prisma.dokumenPeminjaman.findFirst({
      where: {
        peminjaman_id: Number(peminjaman_id),
        jenis: 'KAK'
      }
    });

    if (!existing) {
      return res.status(404).json({ error: 'KAK tidak ditemukan.' });
    }

    await prisma.dokumenPeminjaman.delete({ where: { id: existing.id } });

    return res.json({ success: true, message: 'KAK berhasil dihapus.' });

  } catch (error) {
    console.error('Error deleteKAK:', error);
    return res.status(500).json({ error: 'Gagal menghapus KAK.' });
  }
}

/**
 * Admin meminta revisi dokumen KAK dan mengirimkan notifikasi ke user.
 */
export async function revisiDokumenKAK(req, res) {
  try {
    const { dokumen_id } = req.params;
    const { alasan } = req.body;

    const dokumen = await prisma.dokumenPeminjaman.findUnique({
      where: { id: Number(dokumen_id) },
      include: { peminjaman: { include: { user: true } } }
    });

    if (!dokumen || dokumen.jenis !== 'KAK') {
      return res.status(404).json({ error: 'Dokumen KAK tidak ditemukan.' });
    }

    await prisma.dokumenPeminjaman.update({
      where: { id: Number(dokumen_id) },
      data: {
        status_dokumen: StatusDokumen.REVISI,
        catatan_revisi: alasan,
        is_revisi: false // << tambah ini
      }
    });    

    // Simpan flow revisi di userState
    if (dokumen.peminjaman.user?.telegram_id && global.bot) {
      userState.set(dokumen.peminjaman.user.telegram_id, {
        flow: "pinjam",
        step: "UPLOAD_KAK",
        revisi: true,
        data: {
          peminjaman_id: dokumen.peminjaman_id
        }
      });

      await global.bot.telegram.sendMessage(
        dokumen.peminjaman.user.telegram_id.toString(),
        `📄 *Dokumen KAK perlu direvisi!*\n\n📌 *Catatan Admin:*\n${alasan}\n\n` +
        `Silakan klik tombol di bawah ini untuk mengunggah ulang file KAK.`,
        {
          parse_mode: 'Markdown',
          reply_markup: {
            inline_keyboard: [[
              {
                text: "📤 Upload Ulang KAK",
                callback_data: `UPLOAD_KAK_REVISI_${dokumen.peminjaman_id}`
              }
            ]]
          }
        }
      );
    }

    return res.json({ success: true });

  } catch (error) {
    console.error('Error revisiDokumenKAK:', error);
    return res.status(500).json({ error: 'Gagal menandai dokumen sebagai revisi.' });
  }
}

/**
 * User mengunggah ulang dokumen KAK setelah direvisi.
 */