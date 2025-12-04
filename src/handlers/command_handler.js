import {
  handleActiveLoans,
  handleLoanHistory,
  handleCekStatus,
  handleLoanDetail
} from "../controllers/peminjaman/status_controller.js";
import { userState } from "../state.js";

/**
 * Registrasi semua command Telegram berbasis /command atau teks ketikan
 */
export function registerCommandHandlers(bot, isVerified, botController, startPinjamFlow) {
  
  const registerMenuHandler = (command, hearsText, handler) => {
    bot.command(command, isVerified, (ctx) => handler(ctx));
    bot.hears(hearsText, isVerified, (ctx) => handler(ctx));
  };

  // 📌 Menu utama
  registerMenuHandler("ceksarpras", "Cek Sarpras", botController.handleListSarpras);
  registerMenuHandler("pinjam", "Pinjam", startPinjamFlow);
  registerMenuHandler("cekstatuspeminjaman", "Cek Status Peminjaman", handleCekStatus);
  registerMenuHandler("peraturanpeminjaman", "Peraturan Peminjaman", (ctx) =>
    botController.sendInformasi(ctx, 'peraturan')
  );

  // 📌 Menu informasi/edukasi
  registerMenuHandler("faq", "FAQ", (ctx) => botController.sendInformasi(ctx, 'faq'));
  registerMenuHandler("syarat", "Syarat", (ctx) => botController.sendInformasi(ctx, 'syarat'));
  registerMenuHandler("panduan", "Panduan", (ctx) => botController.sendInformasi(ctx, 'panduan'));
  registerMenuHandler("peraturan", "Peraturan", (ctx) => botController.sendInformasi(ctx, 'peraturan'));

  // 📌 Command bantuan /bantuan
  bot.command("bantuan", async (ctx) => {
    await ctx.reply("Silakan pilih topik bantuan:", {
      reply_markup: {
        inline_keyboard: [
          [{ text: "📘 Panduan", callback_data: "menu_panduan" }],
          [{ text: "📌 FAQ", callback_data: "menu_faq" }],
          [{ text: "📋 Syarat", callback_data: "menu_syarat" }],
          [{ text: "⚖️ Peraturan", callback_data: "menu_peraturan" }]
        ]
      }
    });
  });

  // 📌 Command untuk cek status peminjaman
  bot.command("peminjamanaktif", isVerified, async (ctx) => {
    await handleActiveLoans(ctx);
  });

  bot.command("riwayatpeminjaman", isVerified, async (ctx) => {
    await handleLoanHistory(ctx);
  });

  // 📌 Command batal proses peminjaman
  bot.command("batal", isVerified, async (ctx) => {
    userState.delete(ctx.from.id);
    await ctx.reply("🚫 Proses peminjaman dibatalkan. Kamu bisa mulai ulang dengan /pinjam.");
  });

  // 📌 Perintah berbasis pola teks (untuk detail peminjaman)
  bot.hears(/^\/detail_(\d+)/, async (ctx) => {
    const id = ctx.match[1];
    await handleLoanDetail(ctx, id);
  });

  // 📌 Perintah berbasis pola teks (untuk batal peminjaman tertentu)
  bot.hears(/^\/batal_(\d+)/, async (ctx) => {
    const id = ctx.match[1];
    await ctx.reply(`Apakah Anda yakin ingin membatalkan peminjaman ID ${id}?\nSilakan kirim alasan pembatalan.`);
    userState.set(ctx.from.id, { flow: "cancelLoan", loanId: id });
  });

  // 📌 Handler fallback: untuk command tidak dikenal
  bot.on("text", async (ctx, next) => {
    const knownCommands = [
      "/start", "/ceksarpras", "/pinjam", /* dst. */
    ];
    const text = ctx.message?.text;
    if (text?.startsWith("/") && !knownCommands.includes(text.split(" ")[0])) {
      await ctx.reply(
        "❌ Perintah tidak dikenali.\n\n" +
        "Gunakan /start untuk melihat daftar perintah yang tersedia."
      );
      // Note: tidak return di sini, biarkan lanjut ke handler lain
    }
    // lanjut ke handler berikutnya (termasuk registerTextHandler)
    return next();
  });  
}