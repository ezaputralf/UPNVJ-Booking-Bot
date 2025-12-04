// src/handlers/text_handler.js

import axios from "axios";
import { onPinjamText } from "../controllers/peminjaman/pinjamFlow.js";
import prisma from '../config/db.js';

/**
 * Handler untuk semua input teks biasa (bukan command)
 */
export function registerTextHandler(bot, userState, botController) {
  
  bot.on("text", async (ctx, next) => {
    console.log("[TEXT_HANDLER] menerima text:", ctx.message.text, "state:", userState.get(ctx.from.id));
    const state = userState.get(ctx.from.id);

    // 📌 Kalau user dalam flow pembatalan pinjaman
    if (state && state.flow === "cancelLoan") {
      const loanId = state.loanId;
      const reason = ctx.message.text;
      try {
        const response = await axios.put(
          `${process.env.API_BASE_URL}/peminjaman/cancel/${loanId}`,
          { alasan: reason }
        );
        if (response.data.success) {
          await ctx.reply(`✅ Peminjaman ID ${loanId} berhasil dibatalkan.`);
        } else {
          await ctx.reply(`⚠️ Gagal membatalkan: ${response.data.error}`);
        }
      } catch (error) {
        console.error("Error cancelling loan:", error.response?.data || error);
        const errorMessage = error.response?.data?.error || "Terjadi kesalahan saat membatalkan.";
        await ctx.reply(errorMessage);
      }
      userState.delete(ctx.from.id);
      return;
    }

    // 📌 Handler untuk verifikasi user (NIM, NIP, Email, OTP)
    const userInput = ctx.message.text;
    const verificationHandlers = {
      waitingForNIM: async (ctx, input) => {
        const result = await botController.verifyMahasiswa(ctx, input);
        if (result === "pending") return;
        if (result === true) {
          userState.delete(ctx.from.id);
          const user = await prisma.user.findUnique({ where: { telegram_id: BigInt(ctx.from.id) } });
          await sendSuccessVerificationMenu(ctx, user);
        }
      },
      waitingForNIP: async (ctx, input) => {
        const result = await botController.verifyStaf(ctx, input);
        userState.delete(ctx.from.id);
        if (result === true) {
          const user = await prisma.user.findUnique({ where: { telegram_id: BigInt(ctx.from.id) } });
          await sendSuccessVerificationMenu(ctx, user);
        }
      },
      waitingForEmail: async (ctx, input) => {
        const result = await botController.verifyEksternal(ctx, input);
        if (result === "pending") return;
      },
      waitingForOTP_Mahasiswa: async (ctx, input) => {
        const result = await botController.verifyMahasiswa(ctx, input);
        if (result === true) {
          userState.delete(ctx.from.id);
          const user = await prisma.user.findUnique({ where: { telegram_id: BigInt(ctx.from.id) } });
          await sendSuccessVerificationMenu(ctx, user);
        }
      },
      waitingForOTP_Eksternal: async (ctx, input) => {
        const result = await botController.verifyEksternal(ctx, input);
        if (result === true) {
          userState.delete(ctx.from.id);
          const user = await prisma.user.findUnique({ where: { telegram_id: BigInt(ctx.from.id) } });
          await sendSuccessVerificationMenu(ctx, user);
        }
      },
    };
    

    const currentState = userState.get(ctx.from.id);
    if (currentState?.type && verificationHandlers[currentState.type]) {
      await verificationHandlers[currentState.type](ctx, userInput);
      return;
    }
    
    if (currentState?.type && !verificationHandlers[currentState.type]) {
      console.warn(`Tidak ada handler untuk state: ${currentState.type}`);
    }    

    // 📌 Fallback untuk input NIM langsung
    if (!currentState && /^\d{10}$/.test(userInput)) {
      userState.set(ctx.from.id, { type: "waitingForNIM" });
      await verificationHandlers["waitingForNIM"](ctx, userInput);
      return;
    }    

    // 📌 Fallback untuk flow pinjam
    const handled = await onPinjamText(ctx);
    if (handled) return;

    return next();
  });
}

// Function kecil untuk reply sukses setelah verifikasi
async function sendSuccessVerificationMenu(ctx, user) {
  if (!user || !user.nama) {
    await ctx.reply("❌ Terjadi kesalahan saat mengambil data pengguna.");
    return;
  }

  const menuButtons = [
    [{ text: "📘 Panduan", callback_data: "menu_panduan" }],
    [{ text: "📌 FAQ", callback_data: "menu_faq" }],
    [{ text: "📋 Syarat", callback_data: "menu_syarat" }],
    [{ text: "⚖️ Peraturan", callback_data: "menu_peraturan" }]
  ];

  await ctx.reply(
    `✅ *Verifikasi berhasil!*\n\n` +
    `👋 *Halo ${user.nama}!* Selamat datang di *Layanan Peminjaman Sarpras* UPNVJ.\n\n` +
    `Gunakan perintah berikut untuk menggunakan layanan utama:\n\n` +
    `• /ceksarpras — Melihat daftar sarana dan prasarana.\n` +
    `• /pinjam — Mengajukan permohonan peminjaman.\n` +
    `• /cekstatuspeminjaman — Melihat status peminjaman Anda.\n\n` +
    `Untuk informasi tambahan, Anda dapat menggunakan tombol berikut:\n`,
    {
      parse_mode: "Markdown",
      reply_markup: { inline_keyboard: menuButtons }
    }
  );
}