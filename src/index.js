// src/index.js

import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import cron from 'node-cron';
import cors from 'cors';
import { checkSuratReminder } from './services/reminder_surat.js';
import sarpras_routes from './routes/sarpras_routes.js';
import user_routes from './routes/user_routes.js';
import admin_routes from './routes/admin_routes.js';
import organisasi_routes from './routes/organisasi_routes.js';
import peminjaman_routes from './routes/peminjaman_routes.js';
import kak_routes from './routes/kak_routes.js';
import disposisi_routes from './routes/disposisi_routes.js';
import messageRoutes from './routes/message_routes.js';
import bot from './bot.js';
//import { autoSetStatusSelesai } from "./services/auto_status_service.js";
import alatRoutes from './routes/alat_routes.js';
import testPromoteRoutes from './routes/test_promote.js';
import { autoMarkPeminjamanSelesai } from './controllers/peminjaman/peminjaman_controller.js';
//import { autoRejectKAK } from './services/autoRejectKAK.js';
//import { autoCompleteLoans } from "./services/autoCompleteLoans.js";
import webhookRoutes from './routes/webhook_routes.js';

dotenv.config();
const app = express();
const port = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));
app.use('/dashboard', express.static(path.join(process.cwd(), 'src/dashboard')));
app.use('/', webhookRoutes);

// Fix JSON.stringify BigInt
const customReplacer = (key, value) => {
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return value.toISOString();
  return value;
};
app.use((req, res, next) => {
  const originalJson = res.json;
  res.json = function (data) {
    const safeData = JSON.parse(JSON.stringify(data, customReplacer));
    return originalJson.call(this, safeData);
  };
  next();
});

// Tambahkan setelah app.use() dan sebelum app.listen()
// app.post(`/bot${process.env.BOT_TOKEN}`, async (req, res) => {
//   const userId = req.body?.message?.from?.id || req.body?.callback_query?.from?.id || "UNKNOWN";
//   console.time(`handleUpdate-${userId}`);
//   await bot.handleUpdate(req.body);
//   console.timeEnd(`handleUpdate-${userId}`);
//   res.status(200).send('OK');
// });

// API Routes
app.use('/sarpras', sarpras_routes);
app.use('/users', user_routes);
app.use('/admin', admin_routes);
app.use('/organisasi', organisasi_routes);
app.use('/peminjaman', peminjaman_routes);
app.use('/kak', kak_routes);
app.use('/disposisi', disposisi_routes);
app.use('/admin', messageRoutes);
app.use('/alat', alatRoutes);
app.use('/peminjaman', testPromoteRoutes);

// Redirect Root
app.get('/', (req, res) => {
  res.redirect('/dashboard/admin.html');
});

// Run Express Server
app.listen(port, () => {
  console.log(`🚀 Server berjalan di http://localhost:${port}`);
});

// Cron untuk reminder surat
cron.schedule('0 * * * *', async () => {
  console.log("[CRON] Menjalankan reminder surat peminjaman...");
  await checkSuratReminder();
});

// Cron untuk set status selesai
// cron.schedule('30 0 * * *', async () => {
//   console.log("[CRON] Menjalankan auto set status selesai...");
//   await autoSetStatusSelesai();
// });

setInterval(autoMarkPeminjamanSelesai, 5 * 60 * 1000); // tiap 5 menit

// Cron untuk auto-reject peminjaman tanpa KAK setelah 7 hari
cron.schedule('* * * * *', async () => {
  //console.log("[CRON] Menjalankan auto reject peminjaman tanpa KAK...");
  //await autoRejectKAK();
});

cron.schedule('*/1 * * * *', async () => {
  //console.log("[CRON] Menjalankan auto-complete setiap menit...");
  //await autoCompleteLoans();
});
