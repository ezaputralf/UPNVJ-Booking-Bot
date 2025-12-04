// src/webhook.js

import ngrok from '@ngrok/ngrok';
import dotenv from 'dotenv';
import bot from './bot.js';
import axios from 'axios';

dotenv.config();

const port = process.env.PORT || 3000;

(async () => {
  try {
    // Membuka koneksi ngrok ke server lokal
    const listener = await ngrok.connect({
      addr: port,
      authtoken: process.env.NGROK_AUTH_TOKEN,
    });

    const url = listener.url();
    console.log(`Ngrok aktif di: ${url}`);

    // Mengatur webhook Telegram ke URL ngrok
    const webhookPath = `/bot${process.env.BOT_TOKEN}`;
    const fullWebhookUrl = `${url}${webhookPath}`;

    await bot.telegram.setWebhook(fullWebhookUrl);
    console.log(`Webhook berhasil dihubungkan: ${fullWebhookUrl}`);

    // Menjaga koneksi ngrok tetap aktif
    setInterval(async () => {
      try {
        await axios.get(`${url}/`);
      } catch (err) {}
    }, 25_000);

    console.log('Webhook aktif dan sistem siap digunakan.');

  } catch (err) {
    console.error('Gagal menginisialisasi webhook:', err.message);
  }
})();