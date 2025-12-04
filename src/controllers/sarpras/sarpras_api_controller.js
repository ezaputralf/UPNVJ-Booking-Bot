// src/controllers/sarpras_api_controller.js

import prisma from "../../config/db.js";

/* ========================================================================
   HELPER
======================================================================== */

/**
 * Mencari sarpras berdasarkan ID.
 */
async function findSarprasById(id) {
  return await prisma.sarpras.findUnique({
    where: { sarpras_id: Number(id) },
  });
}

/* ========================================================================
   FUNGSI CRUD SARPRAS
======================================================================== */

/**
 * Menambahkan sarpras baru.
 */
export async function createSarpras(req, res) {
  try {
    const { nama_sarpras, deskripsi, lokasi, kapasitas, photo_urls = [] } = req.body;

    const newSarpras = await prisma.sarpras.create({
      data: { nama_sarpras, deskripsi, lokasi, kapasitas, photo_urls },
    });

    return res.status(201).json(newSarpras);

  } catch (error) {
    console.error("Error createSarpras:", error);
    return res.status(500).json({ error: "Gagal menambahkan sarpras." });
  }
}

/**
 * Mengambil semua data sarpras (bisa filter minimum kapasitas).
 */
export async function getAllSarpras(req, res) {
  try {
    const minCapacity = req.query.min_capacity;
    const whereClause = minCapacity
      ? { kapasitas: { gte: parseInt(minCapacity, 10) } }
      : {};

    const result = await prisma.sarpras.findMany({ where: whereClause });

    return res.json({ success: true, data: result });

  } catch (error) {
    console.error("Error getAllSarpras:", error);
    return res.status(500).json({ success: false, error: "Gagal mengambil data sarpras." });
  }
}

/**
 * Mengambil sarpras berdasarkan ID.
 */
export async function getSarprasById(req, res) {
  try {
    const { id } = req.params;

    const sarprasData = await findSarprasById(id);
    if (!sarprasData) {
      return res.status(404).json({ error: "Sarpras tidak ditemukan." });
    }

    return res.json(sarprasData);

  } catch (error) {
    console.error("Error getSarprasById:", error);
    return res.status(500).json({ error: "Gagal mengambil data sarpras." });
  }
}

/**
 * Mengupdate data sarpras.
 */
export async function updateSarpras(req, res) {
  try {
    const { id } = req.params;
    const { nama_sarpras, deskripsi, lokasi, kapasitas, photo_urls } = req.body;

    const existingSarpras = await findSarprasById(id);
    if (!existingSarpras) {
      return res.status(404).json({ error: "Sarpras tidak ditemukan." });
    }

    const updatedSarpras = await prisma.sarpras.update({
      where: { sarpras_id: Number(id) },
      data: {
        nama_sarpras: nama_sarpras ?? existingSarpras.nama_sarpras,
        deskripsi: deskripsi ?? existingSarpras.deskripsi,
        lokasi: lokasi ?? existingSarpras.lokasi,
        kapasitas: kapasitas ?? existingSarpras.kapasitas,
        photo_urls: photo_urls ?? existingSarpras.photo_urls,
      },
    });

    return res.json(updatedSarpras);

  } catch (error) {
    console.error("Error updateSarpras:", error);
    return res.status(500).json({ error: "Gagal mengupdate sarpras." });
  }
}

/**
 * Menghapus sarpras berdasarkan ID.
 */
export async function deleteSarpras(req, res) {
  try {
    const { id } = req.params;

    const existingSarpras = await findSarprasById(id);
    if (!existingSarpras) {
      return res.status(404).json({ error: "Sarpras tidak ditemukan." });
    }

    await prisma.sarpras.delete({
      where: { sarpras_id: Number(id) },
    });

    return res.json({ message: "Sarpras berhasil dihapus." });

  } catch (error) {
    console.error("Error deleteSarpras:", error);
    return res.status(500).json({ error: "Gagal menghapus sarpras." });
  }
}

/* ========================================================================
   FUNGSI DETAIL SARPRAS
======================================================================== */

/**
 * Mengambil semua sarpras beserta daftar peminjamannya.
 */
export async function getSarprasDetail(req, res) {
  try {
    const sarprasData = await prisma.sarpras.findMany({
      include: {
        peminjaman: {
          where: {
            status: { in: ['PENDING', 'APPROVED', 'WAITING'] },
            status_akhir: null, // hanya yang aktif
          },
          select: {
            tgl_pengajuan: true,
            tgl_pinjam: true,
            jam_mulai: true,
            jam_selesai: true,
            status: true,
            alasan_pinjam: true,
            detail_organisasi: true,
          },
        }        
      },
    });

    return res.json({ success: true, sarpras: sarprasData });

  } catch (error) {
    console.error("Error getSarprasDetail:", error);
    return res.status(500).json({ success: false, error: "Gagal mengambil data detail sarpras." });
  }
}