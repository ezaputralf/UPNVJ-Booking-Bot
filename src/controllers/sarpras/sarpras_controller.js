// src/controllers/sarpras_controller.js

import axios from "axios";
import dotenv from "dotenv";
import { formatBookingList } from "../../utils/booking_formatter.js";

dotenv.config();

const API_BASE_URL = process.env.API_BASE_URL;
const axiosInstance = axios.create({ baseURL: API_BASE_URL });

/* ========================================================================
   HELPER FUNCTIONS
======================================================================== */

/**
 * Mengambil pesan error dari Axios.
 */
const getErrorMessage = (error) => 
  error.response?.data || error.message;

/**
 * Membuat inline keyboard dari daftar sarpras.
 */
const generateInlineKeyboard = (sarpras) =>
  sarpras.map((item) => [
    {
      text: `ID ${item.sarpras_id}: ${item.nama_sarpras}`,
      callback_data: `detail_${item.sarpras_id}`,
    }
  ]);

/* ========================================================================
   HANDLER UTAMA UNTUK BOT
======================================================================== */

/**
 * Menampilkan daftar sarpras ke user dalam bentuk tombol.
 */
export async function handleListSarpras(ctx) {
  try {
    const sarprasRes = await axiosInstance.get("/sarpras/detail");
    const alatRes = await axiosInstance.get("/alat");

    const sarpras = sarprasRes.data?.sarpras || [];
    const alat = alatRes.data?.data || [];

    const grouped = {
      AUDITORIUM: [],
      RUANG_RAPAT: [],
      LAPANGAN: [],
    };

    for (const item of sarpras) {
      if (grouped[item.jenis]) {
        grouped[item.jenis].push(item);
      }
    }

    await ctx.reply(
      "📋 *Daftar Sarana & Prasarana*\n\n" +
      "Silakan pilih fasilitas di bawah ini. Tombol akan menampilkan jadwal atau detail dari fasilitas tersebut 👇",
      { parse_mode: "Markdown" }
    );

    // Tampilkan Sarpras per kategori
    for (const [jenis, list] of Object.entries(grouped)) {
      if (list.length === 0) continue;

      const namaKategori =
        jenis === "AUDITORIUM" ? "📍 *AUDITORIUM*" :
        jenis === "RUANG_RAPAT" ? "📍 *RUANG RAPAT*" :
        jenis === "LAPANGAN" ? "📍 *LAPANGAN*" : `📍 *${jenis}*`;

      const keyboard = list.map(s => [
        { text: s.nama_sarpras, callback_data: `detail_${s.sarpras_id}` }
      ]);

      await ctx.reply(namaKategori, {
        parse_mode: "Markdown",
        reply_markup: { inline_keyboard: keyboard }
      });
    }

    // Daftar Alat
    if (alat.length > 0) {
      await ctx.reply("📍 *ALAT*", {
        parse_mode: "Markdown",
        reply_markup: {
          inline_keyboard: [
            [{ text: "🔧 Lihat Daftar Alat", callback_data: "show_alat_list" }]
          ]
        }
      });
    }

    // 🔙 Tambahkan tombol navigasi kembali
    await ctx.reply("🔽 Selesai melihat daftar? Kembali ke menu utama di bawah ini:", {
      parse_mode: "Markdown",
      reply_markup: {
        inline_keyboard: [
          [{ text: "🏠 Kembali ke Menu Utama", callback_data: "back_to_start" }]
        ]
      }
    });    

  } catch (error) {
    console.error("Error handleListSarpras:", error);
    await ctx.reply("🚫 Gagal mengambil data sarpras.");
  }
}

/**
 * Menampilkan detail sarpras tertentu + daftar booking.
 */
export async function handleDetailSarpras(ctx) {
  try {
    const { data } = ctx.callbackQuery;
    const [, id] = data.split("_");

    const response = await axiosInstance.get("/sarpras/detail");
    const selectedSarpras = response.data.sarpras.find(
      (s) => String(s.sarpras_id) === id
    );

    if (!selectedSarpras) {
      await ctx.answerCbQuery("❌ Sarpras tidak ditemukan.");
      return;
    }

    const { nama_sarpras, lokasi, kapasitas, deskripsi } = selectedSarpras;
    const { text: bookingList, totalPage } = formatBookingList(selectedSarpras, "all", 1);

    const infoText =
      `🏢 *${nama_sarpras}*\n\n` +
      `📍 *Lokasi:* ${lokasi || "Belum diatur"}\n` +
      `👥 *Kapasitas:* ${kapasitas || "-"} orang\n` +
      `📝 *Deskripsi:* ${deskripsi || "Belum ada deskripsi."}\n\n` +
      `📋 *Jadwal Peminjaman — Semua Status*\n\n${bookingList}`;

    const filterButtons = [
      [
        { text: "✅ Disetujui", callback_data: `filter_approved_${id}` },
        { text: "⏳ Pending", callback_data: `filter_pending_${id}` },
        { text: "🕓 Antrean", callback_data: `filter_waiting_${id}` },
        { text: "🔄 Semua", callback_data: `filter_all_${id}` },
      ],
    ];

    if (totalPage > 1) {
      filterButtons.push([
        { text: "➡ Selanjutnya", callback_data: `page_2_status_all_${id}` }
      ]);
    }

    // 🔙 Tambah tombol kembali
    filterButtons.push([
      { text: "⬅️ Kembali ke Daftar Sarpras", callback_data: "back_to_list" }
    ]);

    await ctx.reply(infoText, {
      parse_mode: "Markdown",
      reply_markup: { inline_keyboard: filterButtons }
    });

    await ctx.answerCbQuery();

  } catch (error) {
    console.error("Error handleDetailSarpras:", error);
    await ctx.answerCbQuery("❌ Gagal menampilkan detail sarpras.");
  }
}

export async function handleListAlat(ctx) {
  try {
    const today = new Date().toISOString().split("T")[0];
    const res = await axiosInstance.get(`/alat/tersedia/${today}`);
    const alatList = res.data?.data || [];

    if (!alatList.length) {
      await ctx.reply("❌ Tidak ada alat yang tersedia saat ini.");
      return;
    }

    const listText = alatList.map(a => {
      const icon = a.stok_dinamis > 0 ? "✅" : "❌";
      return `${icon} ${a.nama_alat} — tersedia ${a.stok_dinamis} dari ${a.stok_total} unit`;
    }).join("\n");

    await ctx.reply(
      "🧰 *Daftar Alat Tersedia Hari Ini:*\n\n" + listText,
      { parse_mode: "Markdown" }
    );

    await ctx.reply("Kembali ke menu utama:", {
      reply_markup: {
        inline_keyboard: [
          [{ text: "🏠 Menu Utama", callback_data: "back_to_start" }]
        ]
      }
    });

  } catch (err) {
    console.error("Error handleListAlat:", err);
    await ctx.reply("❌ Gagal mengambil data alat.");
  }
}