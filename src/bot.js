// src/bot.js

// Import library utama dan modul internal
import { Telegraf } from "telegraf";
import dotenv from "dotenv";
import prisma from "./config/db.js";
import { userState } from "./state.js";
import botController from "./controllers/bot_controller.js";
import { startPinjamFlow } from "./controllers/peminjaman/pinjamFlow.js";
import { isVerified } from "./middlewares.js";

// Import semua handler bot
import { registerStartHandler } from './handlers/start_handler.js';
import { registerRoleHandlers } from './handlers/role_handler.js';
import { registerCommandHandlers } from './handlers/command_handler.js';
import { registerCallbackHandlers } from './handlers/callback_handler.js';
import { registerTextHandler } from './handlers/text_handler.js';
import { registerDocumentHandler } from './handlers/document_handler.js';

// Load variabel lingkungan dari .env
dotenv.config();

// Cek ketersediaan token bot
if (!process.env.BOT_TOKEN) {
  console.error("❌ BOT_TOKEN tidak ditemukan di .env");
  process.exit(1);
}

// Inisialisasi bot dengan Telegraf
const bot = new Telegraf(process.env.BOT_TOKEN);

// === Registrasi semua handler ===
registerStartHandler(bot, prisma, botController);
registerRoleHandlers(bot, userState);
registerCommandHandlers(bot, isVerified, botController, startPinjamFlow);
registerCallbackHandlers(bot, botController, userState);
registerTextHandler(bot, userState, botController);
registerDocumentHandler(bot);

// Fallback jika pesan tidak dikenali
bot.on("message", async (ctx) => {
  if (!ctx.message.text?.startsWith('/')) {
    await ctx.reply(
      "❓ *Pesan tidak dikenali.*\n\n" +
      "Silakan gunakan perintah yang tersedia atau ketik /start untuk kembali ke menu utama dan melihat panduan serta layanan yang tersedia.",
      { parse_mode: "Markdown" }
    );
  }
  console.log("Fallback pesan masuk:", ctx.message.text || ctx.message);
});


// Global error handler
bot.catch((err, ctx) => {
  console.error("🔥 Global Bot Error:", err);
  ctx.reply("🚫 Terjadi kesalahan sistem. Silakan coba lagi.");
});

// Export bot instance
export default bot;