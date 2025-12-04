// src/controllers/alat_controller.js

import prisma from '../../config/db.js';

/**
 * Ambil semua alat
 */
export async function getAllAlat(req, res) {
  try {
    const alatList = await prisma.alat.findMany({
      orderBy: { id: 'desc' }
    });
    return res.json({ success: true, data: alatList });
  } catch (error) {
    console.error("Error getAllAlat:", error);
    return res.status(500).json({ success: false, error: "Gagal mengambil data alat" });
  }
}

/**
 * Ambil alat berdasarkan ID
 */
export async function getAlatById(req, res) {
  try {
    const id = Number(req.params.id);
    const alat = await prisma.alat.findUnique({ where: { id } });

    if (!alat) {
      return res.status(404).json({ success: false, error: "Alat tidak ditemukan" });
    }

    return res.json(alat);
  } catch (error) {
    console.error("Error getAlatById:", error);
    return res.status(500).json({ success: false, error: "Gagal mengambil data alat" });
  }
}

/**
 * Tambah alat baru
 */
export async function createAlat(req, res) {
  try {
    const { nama_alat, stok_total } = req.body;

    if (!nama_alat || isNaN(stok_total)) {
      return res.status(400).json({ success: false, error: "Nama dan stok wajib diisi" });
    }

    const alat = await prisma.alat.create({
      data: {
        nama_alat,
        stok_total: Number(stok_total),
        stok_tersedia: Number(stok_total)
      }
    });

    return res.status(201).json({ success: true, data: alat });
  } catch (error) {
    console.error("Error createAlat:", error);
    return res.status(500).json({ success: false, error: "Gagal menambahkan alat" });
  }
}

/**
 * Update alat
 */
export async function updateAlat(req, res) {
  try {
    const id = Number(req.params.id);
    const { nama_alat, stok_total } = req.body;

    const alat = await prisma.alat.findUnique({ where: { id } });
    if (!alat) return res.status(404).json({ success: false, error: "Alat tidak ditemukan" });

    const stokBaru = Number(stok_total);
    if (isNaN(stokBaru) || stokBaru < 0) {
      return res.status(400).json({ success: false, error: "Stok harus angka positif" });
    }

    const stokTersediaBaru = Math.max(0, stokBaru - (alat.stok_total - alat.stok_tersedia));

    const updated = await prisma.alat.update({
      where: { id },
      data: {
        nama_alat: nama_alat || alat.nama_alat,
        stok_total: stokBaru,
        stok_tersedia: stokTersediaBaru
      }
    });

    return res.json({ success: true, data: updated });
  } catch (error) {
    console.error("Error updateAlat:", error);
    return res.status(500).json({ success: false, error: "Gagal memperbarui alat" });
  }
}

/**
 * Hapus alat
 */
export async function deleteAlat(req, res) {
  try {
    const id = Number(req.params.id);

    const existing = await prisma.alat.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ success: false, error: "Alat tidak ditemukan" });

    await prisma.alat.delete({ where: { id } });

    return res.json({ success: true, message: "Alat berhasil dihapus" });
  } catch (error) {
    console.error("Error deleteAlat:", error);
    return res.status(500).json({ success: false, error: "Gagal menghapus alat" });
  }
}

export async function getAlatTersediaByTanggal(req, res) {
  try {
    const { tanggal } = req.params;
    const tgl = new Date(tanggal);
    if (isNaN(tgl)) return res.status(400).json({ success: false, error: "Format tanggal tidak valid" });

    const semuaAlat = await prisma.alat.findMany();

    const peminjaman = await prisma.peminjaman.findMany({
      where: {
        tgl_pinjam: tgl,
        status: { in: ['WAITING', 'PENDING', 'APPROVED'] },
        status_akhir: null
      },
      include: {
        alat_dipinjam: true // ✅ gunakan nama relasi yang benar dari schema
      }
    });

    const alatDipinjam = {};
    for (const pinjam of peminjaman) {
      for (const alat of pinjam.alat_dipinjam) {
        if (!alatDipinjam[alat.alat_id]) alatDipinjam[alat.alat_id] = 0;
        alatDipinjam[alat.alat_id] += alat.jumlah;
      }
    }

    const hasil = semuaAlat.map(a => {
      const terpakai = alatDipinjam[a.id] || 0;
      return {
        ...a,
        stok_dinamis: Math.max(0, a.stok_tersedia - terpakai)
      };
    });

    return res.json({ success: true, data: hasil });

  } catch (err) {
    console.error("❌ getAlatTersediaByTanggal:", err);
    return res.status(500).json({ success: false, error: "Gagal mengambil stok dinamis" });
  }
}
