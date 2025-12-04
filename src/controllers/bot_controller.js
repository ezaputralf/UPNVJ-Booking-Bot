import { verifyMahasiswa } from "./user/auth_controller.js";
import { handleListSarpras, handleDetailSarpras } from "./sarpras/sarpras_controller.js";
import {
  handleCekStatus,
  handleActiveLoans,
  handleLoanHistory,
  handleLoanDetail,
} from "./peminjaman/status_controller.js";
import { userState } from "../state.js";
import prisma from "../config/db.js";
import pkg from "@prisma/client";

const { StatusPeminjaman, StatusDokumen } = pkg;

const botController = {
  /**
   * Handler saat pengguna mengetik /start.
   */
  handleStart: async (ctx) => {
    userState.set(ctx.from.id, { type: "waitingForNIM" });

    await ctx.reply(
      "👋 *Selamat datang di UPNVJ Booking Bot!*\n\n" +
      "Silakan masukkan *NIM Anda* untuk memulai proses verifikasi.\n\n" +
      "Contoh: *2110511087*",
      {
        parse_mode: "Markdown",
        reply_markup: { remove_keyboard: true }
      }
    );
  },

  // 🔄 Reuse modular handler
  verifyMahasiswa,
  handleListSarpras,
  handleDetailSarpras,
  handleCekStatus,
  handleActiveLoans,
  handleLoanHistory,
  handleLoanDetail,

  /**
   * Mengirimkan informasi (FAQ, PANDUAN, dll) dari DB.
   */
  sendInformasi: async (ctx, category) => {
    try {
      const info = await prisma.message.findUnique({ where: { category } });

      if (info) {
        await ctx.replyWithHTML(`<b>${category.toUpperCase()}</b>\n\n${info.content}`);
      } else {
        await ctx.reply("Informasi tidak ditemukan.");
      }

    } catch (error) {
      console.error("Gagal mengambil pesan:", error);
      await ctx.reply("🚫 Terjadi kesalahan saat mengambil informasi.");
    }
  },

  /**
   * Handler untuk membatalkan peminjaman.
   */
  handleCancelLoan: async (ctx, peminjamanId, alasan) => {
    try {
      if (!peminjamanId || !alasan) {
        await ctx.reply("❌ ID atau alasan pembatalan tidak valid.");
        return;
      }

      // Update status peminjaman
      await prisma.peminjaman.update({
        where: { peminjaman_id: Number(peminjamanId) },
        data: { status: StatusPeminjaman.DIBATALKAN }
      });

      // Simpan dokumen pembatalan
      await prisma.dokumenPeminjaman.create({
        data: {
          peminjaman_id: Number(peminjamanId),
          jenis: "PEMBATALAN",
          file_path: alasan,
          tanggal_upload: new Date(),
          status_dokumen: StatusDokumen.VALID
        }
      });

      await ctx.reply(
        `✅ Peminjaman ID ${peminjamanId} berhasil dibatalkan.\n\n📝 Alasan: ${alasan}`,
        { parse_mode: "Markdown" }
      );

    } catch (error) {
      console.error("Error handleCancelLoan:", error.response?.data || error.message);
      await ctx.reply("🚫 Gagal memproses pembatalan.");
    }
  }
};

export default botController;