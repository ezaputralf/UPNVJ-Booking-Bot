// src/controllers/message_controller.js

import prisma from '../config/db.js';

/* ========================================================================
   MESSAGE CONTROLLER
======================================================================== */

/**
 * Mengambil pesan berdasarkan kategori tertentu.
 */
export async function getMessageByCategory(req, res) {
  const { category } = req.params;
  try {
    const message = await prisma.message.findUnique({
      where: { category }
    });

    if (!message) {
      return res.status(404).json({ error: 'Message tidak ditemukan.' });
    }

    return res.json(message);

  } catch (error) {
    console.error("Error getMessageByCategory:", error);
    return res.status(500).json({ error: 'Gagal mengambil pesan.' });
  }
}

/**
 * Memperbarui atau membuat konten pesan berdasarkan kategori.
 */
export async function updateMessageContent(req, res) {
  const { category } = req.params;
  const { content } = req.body;

  try {
    const updated = await prisma.message.upsert({
      where: { category },
      update: { content },
      create: { category, content }
    });

    return res.json({ success: true, data: updated });

  } catch (error) {
    console.error("Error updateMessageContent:", error);
    return res.status(500).json({ error: 'Gagal menyimpan pesan.' });
  }
}