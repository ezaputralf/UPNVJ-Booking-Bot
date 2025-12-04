import express from 'express';
import prisma from '../config/db.js';

const router = express.Router();

/**
 * GET /admin/messages/:category
 * Mengambil isi pesan berdasarkan kategori (faq, panduan, syarat, peraturan)
 */
router.get('/messages/:category', async (req, res) => {
  const { category } = req.params;
  try {
    const message = await prisma.message.findUnique({
      where: { category },
    });

    if (!message) {
      return res.status(404).json({ error: 'Pesan tidak ditemukan' });
    }

    return res.json({
      success: true,
      content: message.content,
    });
  } catch (err) {
    console.error('Error fetching message:', err);
    return res.status(500).json({ error: 'Gagal mengambil pesan' });
  }
});

/**
 * PUT /admin/messages/:category
 * Memperbarui isi pesan berdasarkan kategori
 */
router.put('/messages/:category', async (req, res) => {
  const { category } = req.params;
  const { content } = req.body;

  if (!content) {
    return res.status(400).json({ error: 'Isi pesan tidak boleh kosong' });
  }

  try {
    const updated = await prisma.message.upsert({
      where: { category },
      update: { content },
      create: { category, content },
    });

    return res.json({ success: true, data: updated });
  } catch (err) {
    console.error('Error updating message:', err);
    return res.status(500).json({ error: 'Gagal memperbarui pesan' });
  }
});

export default router;
