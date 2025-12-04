import express from 'express';
import bot from '../bot.js';

const router = express.Router();

router.post(`/bot${process.env.BOT_TOKEN}`, async (req, res) => {
  const userId = req.body?.message?.from?.id || req.body?.callback_query?.from?.id || "UNKNOWN";
  console.time(`handleUpdate-${userId}`);
  try {
    await bot.handleUpdate(req.body);
    console.timeEnd(`handleUpdate-${userId}`);
    res.status(200).send('OK');
  } catch (err) {
    console.timeEnd(`handleUpdate-${userId}`);
    console.error("Webhook Error:", err);
    res.status(500).send("Gagal handle update.");
  }
});

export default router;