// src/handlers/start_handler.js

import axios from "axios";
import { formatDate, formatTime } from "../utils/dateUtils.js";
import { userState } from "../state.js";
import pkg from "@prisma/client";
const { StatusDokumen } = pkg;

const API_BASE_URL = process.env.API_BASE_URL;
const axiosInstance = axios.create({ baseURL: API_BASE_URL });

export function registerStartHandler(bot, prisma, botController) {
  bot.start(async (ctx) => {
    const startTime = Date.now(); // ⏱️ Timestamp awal
    console.log(`🕐 /start diterima jam: ${new Date(startTime).toISOString()}`);
    const telegramId = ctx.from.id;
    const menuButtons = [
      [{ text: "📘 Panduan", callback_data: "menu_panduan" }],
      [{ text: "📌 FAQ", callback_data: "menu_faq" }],
      [{ text: "📋 Syarat", callback_data: "menu_syarat" }],
      [{ text: "⚖️ Peraturan", callback_data: "menu_peraturan" }]
    ];

    try {
      const user = await prisma.user.findFirst({ where: { telegram_id: telegramId } });

      if (user) {
        await ctx.reply(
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

        // Cek apakah ada revisi dokumen
        const res = await axiosInstance.get(`/peminjaman/status/${telegramId}`);
        const peminjamanList = res.data?.data || [];

        const revisiKAK = peminjamanList.find(p =>
          p.status === "PENDING" &&
          p.dokumen?.some(d => d.jenis === "KAK" && d.status_dokumen === "REVISI")
        );        

        if (revisiKAK) {
          const { nama_sarpras } = revisiKAK.sarpras;
          const tglPinjam = new Date(revisiKAK.tgl_pinjam);
          const jamMulai = new Date(revisiKAK.jam_mulai);
          const jamSelesai = new Date(revisiKAK.jam_selesai);
          const dok = revisiKAK.dokumen.find(d => d.jenis === "KAK" && d.status_dokumen === "REVISI");

          userState.set(telegramId, {
            flow: "pinjam",
            step: "UPLOAD_KAK",
            revisi: true,
            data: {
              peminjaman_id: revisiKAK.peminjaman_id
            }
          });
        
          await ctx.reply(
            `⚠️ *Perhatian!*\n\n` +
            `Dokumen KAK Anda perlu direvisi untuk peminjaman berikut:\n\n` +
            `🏢 *Sarana/Prasarana:* ${nama_sarpras}\n` +
            `📅 *Tanggal & Waktu Peminjaman:* ${formatDate(tglPinjam)}, ${formatTime(jamMulai)} – ${formatTime(jamSelesai)}\n\n` +
            `📌 *Catatan Admin:*\n${dok.catatan_revisi || "(tidak ada catatan)"}\n\n` +
            `🔄 Klik tombol di bawah untuk upload ulang dokumen revisi Anda.`,
            {
              parse_mode: "Markdown",
              reply_markup: {
                inline_keyboard: [
                  [{ text: "📤 Upload Ulang KAK", callback_data: `UPLOAD_KAK_REVISI_${revisiKAK.peminjaman_id}` }]
                ]
              }
            }
          );
        }

        // 🔔 Cek apakah ada peminjaman status PENDING tapi belum upload dokumen KAK
        const peminjamanBelumKAK = peminjamanList.find(p => {
          const isPending = p.status === "PENDING";
          const belumAdaKAK = !p.dokumen?.some(d => d.jenis === "KAK");
        
          const sekarang = new Date();
          const tanggalPinjam = new Date(p.tgl_pinjam);
          const belumTerjadi = tanggalPinjam >= sekarang;
        
          const createdAt = new Date(p.created_at);
          const batasUpload = new Date(createdAt);
          batasUpload.setDate(batasUpload.getDate() + 7);
          const masihDalamBatasUpload = sekarang <= batasUpload;
        
          return isPending && belumAdaKAK && belumTerjadi && masihDalamBatasUpload;
        });        

        if (peminjamanBelumKAK) {
          const { nama_sarpras } = peminjamanBelumKAK.sarpras;
          const tglPinjam = new Date(peminjamanBelumKAK.tgl_pinjam);
          const jamMulai = new Date(peminjamanBelumKAK.jam_mulai);
          const jamSelesai = new Date(peminjamanBelumKAK.jam_selesai);

          await ctx.reply(
            `📥 *Upload Dokumen KAK Belum Dilakukan*\n\n` +
            `Anda memiliki peminjaman aktif berikut yang belum melampirkan dokumen surat:\n\n` +
            `🏢 *Sarana/Prasarana:* ${nama_sarpras}\n` +
            `📅 *Tanggal & Waktu:* ${formatDate(tglPinjam)}, ${formatTime(jamMulai)} – ${formatTime(jamSelesai)}\n\n` +
            `📄 Silakan unggah dokumen KAK (Surat Pengajuan + Disposisi) maksimal 7 hari setelah pengajuan.`,
            {
              parse_mode: "Markdown",
              reply_markup: {
                inline_keyboard: [
                  [{ text: "📤 Upload Dokumen Sekarang", callback_data: `UPLOAD_KAK_BARU_${peminjamanBelumKAK.peminjaman_id}` }]
                ]
              }
            }
          );
        }


      } else {
        await botController.handleStart(ctx);
      }

    } catch (error) {
      console.error("Error pada /start:", error);
      await ctx.reply("🚫 Terjadi kesalahan internal. Silakan coba lagi nanti.");
    }

    const endTime = Date.now();
    const duration = endTime - startTime;
    console.log(`✅ /start selesai diproses. Durasi: ${duration} ms`);

  });
}