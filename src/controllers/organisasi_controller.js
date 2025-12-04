// src/controllers/organisasi_controller.js

import prisma from '../config/db.js';

/* ========================================================================
   ORGANISASI CONTROLLER
======================================================================== */

/**
 * Menambahkan organisasi baru.
 */
export async function createOrganisasi(req, res) {
  try {
    const { nama_organisasi } = req.body;

    const newOrganisasi = await prisma.organisasi.create({
      data: { nama_organisasi }
    });

    return res.status(201).json(newOrganisasi);

  } catch (error) {
    console.error("Error createOrganisasi:", error);
    return res.status(500).json({ error: 'Gagal menambahkan organisasi.' });
  }
}

/**
 * Mengambil semua data organisasi.
 */
export async function getAllOrganisasi(req, res) {
  try {
    const organisasiList = await prisma.organisasi.findMany();

    return res.json({ success: true, data: organisasiList });

  } catch (error) {
    console.error("Error getAllOrganisasi:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
}

/**
 * Mengambil detail organisasi berdasarkan ID.
 */
export async function getOrganisasiById(req, res) {
  try {
    const { id } = req.params;

    const organisasi = await prisma.organisasi.findUnique({
      where: { organisasi_id: Number(id) }
    });

    if (!organisasi) {
      return res.status(404).json({ error: 'Organisasi tidak ditemukan.' });
    }

    return res.json(organisasi);

  } catch (error) {
    console.error("Error getOrganisasiById:", error);
    return res.status(500).json({ error: 'Gagal mengambil data organisasi.' });
  }
}

/**
 * Memperbarui data organisasi.
 */
export async function updateOrganisasi(req, res) {
  try {
    const { id } = req.params;
    const { nama_organisasi } = req.body;

    const existingOrganisasi = await prisma.organisasi.findUnique({
      where: { organisasi_id: Number(id) }
    });

    if (!existingOrganisasi) {
      return res.status(404).json({ error: 'Organisasi tidak ditemukan.' });
    }

    const updatedOrganisasi = await prisma.organisasi.update({
      where: { organisasi_id: Number(id) },
      data: { nama_organisasi }
    });

    return res.json(updatedOrganisasi);

  } catch (error) {
    console.error("Error updateOrganisasi:", error);
    return res.status(500).json({ error: 'Gagal mengupdate organisasi.' });
  }
}

/**
 * Menghapus organisasi berdasarkan ID.
 */
export async function deleteOrganisasi(req, res) {
  try {
    const { id } = req.params;

    const existingOrganisasi = await prisma.organisasi.findUnique({
      where: { organisasi_id: Number(id) }
    });

    if (!existingOrganisasi) {
      return res.status(404).json({ error: 'Organisasi tidak ditemukan.' });
    }

    await prisma.organisasi.delete({
      where: { organisasi_id: Number(id) }
    });

    return res.json({ message: 'Organisasi berhasil dihapus.' });

  } catch (error) {
    console.error("Error deleteOrganisasi:", error);
    return res.status(500).json({ error: 'Gagal menghapus organisasi.' });
  }
}