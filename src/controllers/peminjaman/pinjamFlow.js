// src/controllers/peminjaman/pinjamFlow.js
import prisma from "../../config/db.js";
import pkg from '@prisma/client';
import axios from "axios";
import dotenv from "dotenv";
import FormData from "form-data";
import fs from "fs";
import path from "path";
import { userState } from "../../state.js";
import { parseAlatTambahan } from "../../utils/alat_parser.js";
import {
  validateTanggalBooking,
  validateWaktuPeminjaman,
  detectConflictType,
  validateKAKFile,
  checkActiveLoanLimit,
  parseNaturalDateInput,
  isPeminjamanExpired,
  validateJumlahAlatInput,
  validateStokAlat
} from "../../rules/validation_rules.js";


dotenv.config();

// Konfigurasi API Base URL
const API_BASE_URL = process.env.API_BASE_URL || "http://localhost:3000";
const axiosInstance = axios.create({ baseURL: API_BASE_URL });
const { StatusPeminjaman } = pkg;

// Definisi semua langkah flow
export const FLOW_STEPS = {
  ASK_CAPACITY: "ASK_CAPACITY",
  CHOOSE_SARPRAS: "CHOOSE_SARPRAS",
  ASK_TANGGAL_WAKTU: "ASK_TANGGAL_WAKTU",
  ANTRE_BENTROK: "ANTRE_BENTROK",
  AWAITING_BENTROK_CONFIRMATION: "AWAITING_BENTROK_CONFIRMATION",
  ASK_ALAT_TAMBAHAN: "ASK_ALAT_TAMBAHAN",
  INPUT_ALAT_JUMLAH: "INPUT_ALAT_JUMLAH",
  AWAITING_ALAT_SELECTION: "AWAITING_ALAT_SELECTION",
  CHOOSE_ORGANISASI: "CHOOSE_ORGANISASI",
  ASK_ORG_DAN_ALASAN: "ASK_ORG_DAN_ALASAN",
  CONFIRM_DATA: "CONFIRM_DATA",
  UPLOAD_KAK: "UPLOAD_KAK",
};

/* ========================================================================
   HELPER FUNCTIONS
======================================================================== */

// Mengambil detail sarpras
async function getSarprasDetail(sarprasId) {
  try {
    const response = await axiosInstance.get(`/sarpras/${sarprasId}`);
    return response.data;
  } catch (error) {
    console.error("Error fetching sarpras detail:", error.response?.data || error);
    return null;
  }
}

// Mengambil detail organisasi
async function getOrganisasiDetail(orgId) {
  try {
    const response = await axiosInstance.get(`/organisasi/${orgId}`);
    return response.data;
  } catch (error) {
    console.error("Error fetching organisasi detail:", error.response?.data || error);
    return null;
  }
}

// Menghapus inline keyboard dari pesan
function clearInlineKeyboard(ctx) {
  return ctx.editMessageReplyMarkup({ inline_keyboard: [] });
}

/* ========================================================================
   FLOW START
======================================================================== */

/**
 * Memulai flow peminjaman.
 * Jika pengguna sudah memiliki peminjaman yang belum disetujui, maka tidak bisa melakukan peminjaman lain.
 */
export async function startPinjamFlow(ctx) {
  const userId = ctx.from.id;
  console.time(`PINJAM_TOTAL_${userId}`);

  // ✅ Ambil data user dari DB berdasarkan telegram_id
  const user = await prisma.user.findUnique({
    where: { telegram_id: BigInt(userId) }
  });

  // ❌ Belum terdaftar atau belum verifikasi
  if (!user || !user.verifikasi) {
    await ctx.reply("❌ Anda belum terverifikasi.\nSilakan lakukan verifikasi terlebih dahulu sebelum mengajukan peminjaman.");
    return;
  }

  // ✅ Cek apakah user masih punya peminjaman aktif (PENDING / APPROVED) di masa mendatang
  const today = new Date();
  const isLimitReached = await checkActiveLoanLimit(prisma, user.user_id);
  if (isLimitReached) {
    await ctx.reply(
      "⛔ Anda sudah memiliki 2 peminjaman aktif (status *PENDING* atau *APPROVED*).\n" +
      "Silakan tunggu hingga salah satu selesai, dibatalkan, atau ditolak sebelum mengajukan kembali.",
      { parse_mode: "Markdown" }
    );
    return;
  }

  // ✅ Lanjut ke flow peminjaman baru
  // Di bagian startPinjamFlow:
  userState.set(userId, {
    flow: "pinjam",
    step: "ASK_CAPACITY",
    data: {
      status: "PENDING"  // ✅ Tambahkan ini
    }
  });


  await ctx.reply(
    "*Anda Memulai Proses Peminjaman Sarpras*\n\n" +
    "Untuk memulai, silakan masukkan jumlah kapasitas maksimal yang dibutuhkan (contoh: 10).",
    { parse_mode: "Markdown" }
  );
  await ctx.reply("Jumlah kapasitas akan digunakan untuk menyaring sarpras yang sesuai. Masukkan angka positif.", { parse_mode: "Markdown" });  
}

/**
 * Menangani input teks selama flow peminjaman.
 */
export async function onPinjamText(ctx) {
  const userId = ctx.from.id;
  const text = ctx.message.text;
  const state = userState.get(userId);
  if (!state || state.flow !== "pinjam") return false;

  try {
    switch (state.step) {
      case FLOW_STEPS.ASK_CAPACITY: {
        const userId = ctx.from.id;
        console.time(`handler-ASK_CAPACITY-${userId}`);

        const overLimit = await checkActiveLoanLimit(prisma, userId, 2);
        if (overLimit) {
          await ctx.reply("❌ Anda sudah memiliki 2 peminjaman aktif yang belum disetujui atau belum lewat tanggal. Harap tunggu hingga salah satunya selesai atau dibatalkan.", { parse_mode: "Markdown" });
          return true; // stop flow
        }
      
        const result = validateJumlahAlatInput(text);
        if (!result.valid) {
          await ctx.reply(result.error);
          return true;
        }
      
        state.data.requestedCapacity = result.value;
      
        const resSarpras = await axiosInstance.get("/sarpras", {
          params: { min_capacity: result.value }
        });
        const sarprasList = resSarpras.data.data || resSarpras.data;
      
        if (!sarprasList.length) {
          userState.delete(userId);
          await ctx.reply("Tidak ada sarpras sesuai kapasitas. Mulai ulang dengan /pinjam.");
          return true;
        }
      
        state.step = FLOW_STEPS.CHOOSE_SARPRAS;
        const keyboard = sarprasList.map(s => [
          { text: `${s.nama_sarpras} (kapasitas: ${s.kapasitas})`, callback_data: `PINJAM_SARPRAS_${s.sarpras_id}` }
        ]);
      
        await ctx.reply("Silakan pilih salah satu sarpras dari daftar tombol yang tersedia.", {
          reply_markup: { inline_keyboard: keyboard }
        });

        console.timeEnd(`handler-ASK_CAPACITY-${userId}`);
        return true;
      }       

      case FLOW_STEPS.ASK_TANGGAL_WAKTU: {
      console.time(`handler-TANGGAL-${userId}`);
      let normalizedText = text;
        if (typeof normalizedText === "string") {
          normalizedText = normalizedText.replace(/[–—]/g, "-"); // Ganti en-dash/em-dash ke strip
        }

        const { tanggal, jamMulai, jamSelesai, error } = parseNaturalDateInput(normalizedText);
        if (error) {
          await ctx.reply(error, { parse_mode: "Markdown" });
          return true;
        }
      
      const waktuError = validateWaktuPeminjaman(jamMulai, jamSelesai);
      const tanggalError = validateTanggalBooking(tanggal, 7);
      
      if (tanggalError || waktuError) {
        await ctx.reply(tanggalError || waktuError, { parse_mode: "Markdown" });
        state.step = FLOW_STEPS.ASK_TANGGAL_WAKTU;
        return true;
      }
      
      
        const { sarpras_id } = state.data;
        const conflictType = await detectConflictType(sarpras_id, tanggal, jamMulai, jamSelesai);
      
        if (conflictType === "APPROVED_BLOCK") {
          await ctx.reply(
            "❌ *Jadwal ini sudah digunakan dan disetujui oleh peminjam lain.*\n\n" +
            "Silakan pilih tindakan selanjutnya:",
            {
              parse_mode: "Markdown",
              reply_markup: {
                inline_keyboard: [
                  [{ text: "🔁 Pilih Sarpras Lain", callback_data: "GANTI_SARPRAS" }],
                  [{ text: "🕓 Ubah Waktu", callback_data: "UBAH_WAKTU" }]
                ]
              }
            }
          );
        
          state.step = "AWAITING_BENTROK_CONFIRMATION";
          return true;
        }         
      
        if (conflictType === "BENTROK") {
          state.step = "AWAITING_BENTROK_CONFIRMATION";
          state.data.status = "WAITING";
          state.data.tanggal = tanggal;
          state.data.jam_mulai = jamMulai;
          state.data.jam_selesai = jamSelesai;
        
          await ctx.reply(
            "⚠️ Jadwal yang Anda pilih *bentrok* dengan peminjam lain dan sedang menunggu persetujuan.\n\n" +
            "Silakan pilih tindakan selanjutnya:",
            {
              parse_mode: "Markdown",
              reply_markup: {
                inline_keyboard: [
                  [{ text: "🔁 Ganti Sarpras", callback_data: "GANTI_SARPRAS" }],
                  [{ text: "🕓 Lanjut Isi Data & Masuk Antrean", callback_data: "ANTRE_WAITING_CONFIRM" }]
                ]
              }
            }
          );
          return true;
        }        
      
        state.data.tanggal = tanggal;
        state.data.jam_mulai = jamMulai;
        state.data.jam_selesai = jamSelesai;
        state.step = FLOW_STEPS.ASK_ALAT_TAMBAHAN;
      
        await ctx.reply(
          "📌 *Langkah Selanjutnya: Pilih Alat Tambahan*\n\n" +
          "Jika Anda membutuhkan alat pendukung kegiatan (seperti mic, proyektor, speaker, dsb), silakan tekan tombol *Pilih Alat*.\n\n" +
          "Jika tidak ada kebutuhan alat tambahan, tekan tombol *Lanjut Tanpa Alat* untuk melanjutkan ke tahap berikutnya.",
          {
            parse_mode: "Markdown",
            reply_markup: {
              inline_keyboard: [
                [{ text: "🧰 Pilih Alat", callback_data: "PINJAM_PILIH_ALAT" }],
                [{ text: "➡️ Lanjut Tanpa Alat", callback_data: "PINJAM_SKIP_ALAT" }]
              ]
            }
          }
        );        

        console.timeEnd(`handler-TANGGAL-${userId}`);
        return true;
      }
      
      

      case FLOW_STEPS.ASK_ALAT_TAMBAHAN: {
        const input = ctx.message.text;
        const alatList = (await axiosInstance.get("/alat")).data.data;
        const parsed = parseAlatTambahan(input, alatList);
      
        if (!parsed.length) {
          await ctx.reply("❌ Input alat tidak dikenali. Contoh: 2 mic wireless, 1 proyektor");
          return true;
        }
      
        state.data.alatTambahan = parsed;
        state.step = FLOW_STEPS.CONFIRM_DATA;
      
        await ctx.reply("✅ Alat tambahan telah dicatat. Berikut ringkasan peminjaman Anda:");
        // Lanjutkan langsung ke CONFIRM_DATA (gunakan kembali logika ringkasan yang sudah ada)
        // Atau kirim manual tombol konfirmasi di sini
        return true;
      }      

      case FLOW_STEPS.INPUT_ALAT_JUMLAH: {
        const jumlah = parseInt(ctx.message.text);
        const alat = state.data._alat_dipilih;
        const existingItem = state.data.alatTambahan?.find(a => a.alat_id === alat.id);
        
        const errStok = validateJumlahAlatInput(
          jumlah,
          alat.stok_tersedia,
          existingItem?.jumlah || 0,
          alat.nama_alat
        );
        if (!errStok.valid) {
          await ctx.reply(errStok.error, { parse_mode: "Markdown" });
          return true;
        }        
      
        // Simpan ke daftar alat
        const alatFinal = {
          alat_id: alat.id,
          jumlah,
          nama: alat.nama_alat
        };
      
        if (!Array.isArray(state.data.alatTambahan)) state.data.alatTambahan = [];

        const existingIndex = state.data.alatTambahan.findIndex(a => a.alat_id === alat.id);

        if (existingIndex !== -1) {
          // Jika alat sudah ada, tambahkan jumlahnya
          state.data.alatTambahan[existingIndex].jumlah += jumlah;
        } else {
          // Jika belum ada, masukkan baru
          state.data.alatTambahan.push({
            alat_id: alat.id,
            jumlah,
            nama: alat.nama_alat
          });
        }
      
        // Re-render ulang daftar alat setiap kali ada perubahan
        state.data.alat_list = state.data.alatTambahan
        .map(a => `• ${a.jumlah} ${a.nama}`)
        .join("\n");

              
        // Kembali ke daftar alat atau lanjut
        state.step = FLOW_STEPS.ASK_ALAT_TAMBAHAN;
      
        await ctx.reply(
          "✅ Alat berhasil ditambahkan.\n" +
          "Apakah Anda ingin menambahkan alat lain?",
          {
            reply_markup: {
              inline_keyboard: [
                [{ text: "🧰 Tambah Alat Lagi", callback_data: "PINJAM_PILIH_ALAT" }],
                [{ text: "➡️ Lanjutkan", callback_data: "PINJAM_SKIP_ALAT" }]
              ]
            }
          }
        );
        return true;
      }
    

      case FLOW_STEPS.ASK_ORG_DAN_ALASAN: {
        const [org, alasan] = text.split("-").map(s => s.trim());
      
        if (!org || !alasan) {
          await ctx.reply("Format tidak valid. Gunakan format: *Nama Organisasi - Alasan Peminjaman*", { parse_mode: "Markdown" });
          return true;
        }
      
        state.data.detail_organisasi = org;
        state.data.alasan_pinjam = alasan;
        state.step = FLOW_STEPS.CONFIRM_DATA;
      
        const ringkasan = `
      🔎 *Ringkasan Peminjaman:*
      • Sarpras: ${state.data.nama_sarpras || "Belum dipilih"}
      • Tanggal: ${state.data.tanggal}
      • Jam: ${state.data.jam_mulai} - ${state.data.jam_selesai}
      • Organisasi: ${state.data.organisasi || "(kosong)"}
      • Detail Organisasi: ${state.data.detail_organisasi}
      • Alat Tambahan: ${state.data.alat_list || "-"}
      • Alasan: ${state.data.alasan_pinjam}
      
      *Apakah sudah benar?*`;
      
        await ctx.reply(ringkasan, {
          parse_mode: "Markdown",
          reply_markup: {
            inline_keyboard: [
              [{ text: "✅ Konfirmasi", callback_data: "PINJAM_CONFIRM" }],
              [{ text: "✏️ Edit Data", callback_data: "PINJAM_EDIT" }]
            ]
          }
        });
      
        return true;
      }      

      default:
        return true;
    }
  } catch (error) {
    console.error("Error onPinjamText:", error.response?.data || error);
    userState.delete(userId);
    await ctx.reply("Terjadi kesalahan. Silakan ketik /pinjam untuk mulai ulang.");
    return true;
  }
}

/**
 * Menangani callback button selama flow peminjaman.
 */
export async function onPinjamCallback(ctx) {
  const userId = ctx.from.id;
  const data = ctx.callbackQuery.data;
  const state = userState.get(userId);

  if (!state || state.flow !== "pinjam") {
    await ctx.answerCbQuery("Tidak ada proses peminjaman aktif.");
    return;
  }

  try {
    if (data.startsWith("PINJAM_SARPRAS_")) {
      const sarprasId = data.replace("PINJAM_SARPRAS_", "");
      state.data.sarpras_id = Number(sarprasId);

      const detail = await getSarprasDetail(sarprasId);
      if (detail?.nama_sarpras) {
        state.data.nama_sarpras = detail.nama_sarpras;
      }

      const sarprasRes = await axios.get(`${process.env.API_BASE_URL}/sarpras/detail`);
      const selectedSarpras = sarprasRes.data.sarpras.find(s => s.sarpras_id === state.data.sarpras_id);

      if (selectedSarpras) {
        await ctx.reply(
          `📌 *Anda memilih:* ${selectedSarpras.nama_sarpras} ` +
          `(${selectedSarpras.kapasitas || "-"} kapasitas)\n\n`,
          { parse_mode: "Markdown" }
        );        
      }

      state.step = FLOW_STEPS.ASK_TANGGAL_WAKTU;
      await clearInlineKeyboard(ctx);
      await ctx.answerCbQuery();
      await ctx.reply(
        "📅 *Silakan ketik tanggal dan jam peminjaman dalam satu baris.*\n\n" +
        "Contoh penulisan:\n`5 Mei 2025, 09:00–15:00`\n\n" +
        "Format: *tanggal*, *jam mulai – jam selesai*",
        { parse_mode: "Markdown" }
      );
      
      await ctx.reply(
        "📌 *Aturan yang perlu diperhatikan:*\n" +
        "• Gunakan **nama bulan** dalam *Bahasa Indonesia* (contoh: Maret, Mei, Agustus)\n" +
        "• Jam peminjaman hanya diperbolehkan antara *07:30 – 16:00 WIB*\n" +
        "• *Durasi minimal* peminjaman adalah *30 menit*\n" +
        "• Tanggal acara harus *minimal 7 hari dari hari ini* dan *tidak lebih dari 1 tahun ke depan*",
        { parse_mode: "Markdown" }
      );              
      return;
    }

    if (data === "GANTI_SARPRAS") {
      const res = await axiosInstance.get("/sarpras", {
        params: { min_capacity: state.data.requestedCapacity }
      });
      const sarprasList = res.data.data || [];
    
      const keyboard = sarprasList.map(s => [
        { text: `${s.nama_sarpras} (kapasitas: ${s.kapasitas})`, callback_data: `PINJAM_SARPRAS_${s.sarpras_id}` }
      ]);
    
      state.step = FLOW_STEPS.CHOOSE_SARPRAS;
      await clearInlineKeyboard(ctx);
      await ctx.answerCbQuery();
      await ctx.reply("Silakan pilih sarpras lain:", {
        reply_markup: { inline_keyboard: keyboard }
      });
      return;
    }
    
    if (data === "ANTRE_WAITING_CONFIRM") {
      state.data.status = "WAITING";
      state.step = FLOW_STEPS.ASK_ALAT_TAMBAHAN;
    
      await ctx.answerCbQuery();
      await ctx.reply(
        "📌 *Langkah Selanjutnya: Pilih Alat Tambahan*\n\n" +
        "Jika Anda membutuhkan alat pendukung kegiatan (seperti mic, proyektor, speaker, dsb), silakan tekan tombol *Pilih Alat*.\n\n" +
        "Jika tidak ada kebutuhan alat tambahan, tekan tombol *Lanjut Tanpa Alat* untuk melanjutkan ke tahap berikutnya.",
        {
          parse_mode: "Markdown",
          reply_markup: {
            inline_keyboard: [
              [{ text: "🧰 Pilih Alat", callback_data: "PINJAM_PILIH_ALAT" }],
              [{ text: "➡️ Lanjut Tanpa Alat", callback_data: "PINJAM_SKIP_ALAT" }]
            ]
          }
        }
      );
      return;
    }    
    

    if (data === "PINJAM_PILIH_ALAT") {
      await clearInlineKeyboard(ctx);
      await ctx.answerCbQuery();
      await ctx.editMessageText("🧰 Silakan pilih alat tambahan:");
    
      const tanggal = state.data.tanggal;
      const res = await axiosInstance.get(`/alat/tersedia/${tanggal}`);
      const alatList = res.data.data.filter(a => a.stok_dinamis > 0);
    
      if (!alatList.length) {
        await ctx.reply("❌ Belum ada alat yang tersedia.");
        return;
      }
    
      state.step = "AWAITING_ALAT_SELECTION";
      state.data._daftarAlat = alatList;
    
      const keyboard = alatList.map(a => [
        { text: `${a.nama_alat} (${a.stok_dinamis} tersedia)`, callback_data: `PILIH_ALAT_${a.id}` }
      ]);      
      keyboard.push([{ text: "❌ Batal Pilih Alat", callback_data: "PINJAM_SKIP_ALAT" }]);
    
      await ctx.reply("Berikut daftar alat yang tersedia", {
        reply_markup: { inline_keyboard: keyboard }
      });
      return;
    }    

    if (data.startsWith("PILIH_ALAT_")) {
      const alatId = Number(data.replace("PILIH_ALAT_", ""));
      const alatDipilih = (state.data._daftarAlat || []).find(a => a.id === alatId);
    
      if (!alatDipilih) {
        await ctx.reply("❌ Alat tidak valid atau sudah dihapus.");
        return;
      }
    
      // Simpan sementara alat yang dipilih
      state.step = FLOW_STEPS.INPUT_ALAT_JUMLAH;
      state.data._alat_dipilih = alatDipilih;
    
      await clearInlineKeyboard(ctx);
      await ctx.answerCbQuery();
      await ctx.reply(
        `Masukkan jumlah unit untuk *${alatDipilih.nama_alat}* yang ingin Anda pinjam:\n\n` +
        "📌 *Aturan Pengisian Jumlah Alat:*\n" +
        "• Masukkan angka sesuai kebutuhan (contoh: 2).\n" +
        `• Jumlah tidak boleh melebihi stok tersedia: *${alatDipilih.stok_tersedia} unit*.\n` +
        "• Jika Anda sudah pernah menambahkan alat ini, jumlahnya akan dijumlahkan otomatis.\n",
        { parse_mode: "Markdown" }
      );      
      return;
    }    
    
    if (data === "PINJAM_SKIP_ALAT") {
      await ctx.answerCbQuery();
      await ctx.editMessageText("silahkan pilih alat tambahan");
      // Cek apakah user sudah menambahkan alat sebelumnya
      if (Array.isArray(state.data.alatTambahan) && state.data.alatTambahan.length > 0) {
        state.data.alat_list = state.data.alatTambahan
          .map(a => `• ${a.jumlah} ${a.nama}`)
          .join("\n");
      } else {
        state.data.alat_list = "-";
      }
    
      state.step = FLOW_STEPS.CHOOSE_ORGANISASI;
    
      const orgRes = await axiosInstance.get("/organisasi");
      const orgList = orgRes.data.data || orgRes.data;
      const orgKeyboard = orgList.map((o) => [
        { text: o.nama_organisasi, callback_data: `PILIH_ORGANISASI_${o.organisasi_id}` }
      ]);
    
      await ctx.answerCbQuery();
      await ctx.reply("Silakan pilih organisasi Anda:", {
        reply_markup: { inline_keyboard: orgKeyboard }
      });
      return;
    }    
    
    if (data.startsWith("PILIH_ORGANISASI_")) {
      const orgId = data.replace("PILIH_ORGANISASI_", "");
      state.data.organisasi_id = Number(orgId);

      const detail = await getOrganisasiDetail(orgId);
      state.data.organisasi = detail?.nama_organisasi || "";

      state.step = FLOW_STEPS.ASK_ORG_DAN_ALASAN;
      await ctx.reply(
        "📌 *Langkah Berikutnya:*\nSilakan kirimkan *nama organisasi dan alasan peminjaman* dalam satu kalimat, dipisahkan tanda hubung `-`.\n\n" +
        "*Format Wajib:*\nNama Organisasi - Alasan Peminjaman\n\n" +
        "*Contoh:* HIMA Teknik - Untuk seminar kewirausahaan\n\n" +
        "📝 *Catatan:*\n• Organisasi sudah Anda pilih sebelumnya, tuliskan ulang untuk keperluan arsip.\n" +
        "• Alasan bisa ditulis singkat sesuai dengan kepentingan acara.\n" +
        "• Jika ada kesalahan, Anda bisa kembali mengedit sebelum konfirmasi akhir.",
        { parse_mode: "Markdown" }
      );        
      return;
    }

    if (data === "PINJAM_CONFIRM") {
      console.time(`handler-CONFIRM-${userId}`);
      await clearInlineKeyboard(ctx);
      try {
        // ✅ Validasi stok alat jika ada
        if (state.data.alatTambahan?.length) {
          const stokErr = await validateStokAlat(state.data.alatTambahan, state.data.tanggal);
          if (stokErr) {
            await ctx.reply(`❌ ${stokErr}`, { parse_mode: "Markdown" });
            return;
          }
        }
    
        const body = {
          telegram_id: ctx.from.id,
          sarpras_id: state.data.sarpras_id,
          adminupnvj_id: 1,
          organisasi_id: state.data.organisasi_id,
          tgl_pinjam: state.data.tanggal,
          jam_mulai: state.data.jam_mulai,
          jam_selesai: state.data.jam_selesai,
          alat_tambahan: state.data.alatTambahan,
          alasan_pinjam: state.data.alasan_pinjam,
          detail_organisasi: state.data.detail_organisasi || "",
          status: state.data.status || "PENDING"
        };
    
        const response = await axiosInstance.post("/peminjaman", body);
    
        if (response.data.success) {
          console.timeEnd(`handler-CONFIRM-${userId}`);
          const id = response.data.data.peminjaman_id;
          state.data.peminjaman_id = id;
    
          console.log("📦 Peminjaman dibuat:", {
            peminjaman_id: id,
            user: ctx.from.id,
            status: body.status,
            alat: state.data.alatTambahan
          });
    
          // ✅ Simpan alat jika ada
          if (state.data.alatTambahan?.length) {
            await axiosInstance.post("/peminjaman/peminjamanalat", {
              peminjaman_id: id,
              alatList: state.data.alatTambahan,
            });
          }
    
          // ✅ Status = WAITING ➜ Tidak upload KAK
          if (body.status === "WAITING") {
            userState.delete(ctx.from.id);
            await ctx.reply(
              "🕓 *Permintaan Anda telah masuk antrean!*\n\n" +
              "⏳ Silakan tunggu notifikasi apabila jadwal tersedia dan peminjaman Anda diproses.",
              { parse_mode: "Markdown" }
            );
            return;
          }
    
          // ✅ Status = PENDING ➜ lanjut upload KAK
          state.step = FLOW_STEPS.UPLOAD_KAK;
          await ctx.reply(
            "📥 *Peminjaman berhasil dibuat!*\n\n" +
            "Silakan upload *Surat Permohonan + Disposisi* (format PDF).\n" +
            "📌 Upload wajib dilakukan maksimal *7 hari* sejak pengajuan.",
            {
              parse_mode: "Markdown",
              reply_markup: {
                inline_keyboard: [
                  [{ text: "📤 Upload KAK", callback_data: `UPLOAD_KAK_REVISI_${id}` }]
                ]
              }
            }
          );
    
        } else {
          await ctx.reply("❌ Gagal membuat peminjaman: " + (response.data.error || ""), { parse_mode: "Markdown" });
          userState.delete(ctx.from.id);
        }
    
      } catch (err) {
        console.error("Error creating peminjaman:", err.response?.data || err);
        await ctx.reply("🚫 Terjadi kesalahan saat menyimpan peminjaman. Silakan coba ulang.", { parse_mode: "Markdown" });
        userState.delete(ctx.from.id);
        console.timeEnd(`handler-CONFIRM-${userId}`);
      }
      return;
    }       
    
    if (data === "PINJAM_EDIT") {
      // Reset userState untuk mulai dari awal (Tanya Kapasitas)
      userState.set(ctx.from.id, {
        flow: "pinjam",
        step: FLOW_STEPS.ASK_CAPACITY,
        data: {}
      });
    
      await clearInlineKeyboard(ctx);
      await ctx.answerCbQuery();
      await ctx.reply(
        "Anda memilih untuk mengedit data peminjaman.\n\nSilakan masukkan kapasitas maksimal yang Anda butuhkan (contoh: 10, 20, dst).",
        { parse_mode: "Markdown" }
      );
      return;
    }    

  } catch (error) {
    console.error("Error onPinjamCallback:", error.response?.data || error);
    await ctx.reply("Terjadi kesalahan dalam pemilihan opsi. Silakan ulangi dengan /pinjam.");
  }
}

/**
 * Menangani upload dokumen (KAK) selama flow.
 */
export async function onPinjamDocument(ctx) {
  const userId = ctx.from.id;
  const state = userState.get(userId);

  if (!state || state.flow !== "pinjam" || (state.step !== "UPLOAD_KAK" && !state.revisi)) {
    return false;
  }

  try {
    const document = ctx.message.document;
    if (!document) {
      return ctx.reply("❌ Tidak ada file yang terdeteksi.");
    }

    const { file_id, file_name, file_size, mime_type } = document;

    // Validasi file (format & ukuran)
    const errorMsg = validateKAKFile(mime_type, file_size);
    if (errorMsg) {
      await ctx.reply(errorMsg);
      return true;
    }

    // Ambil link dan unduh file
    const fileLink = await ctx.telegram.getFileLink(file_id);
    const response = await axios.get(fileLink.href, { responseType: "stream" });

    const tempFileName = `temp-${Date.now()}-${file_name}`;
    const tempFilePath = path.join(process.cwd(), tempFileName);
    const writer = fs.createWriteStream(tempFilePath);

    response.data.pipe(writer);
    await new Promise((resolve, reject) => {
      writer.on("finish", resolve);
      writer.on("error", reject);
    });

    // Upload ke backend
    const formData = new FormData();
    formData.append("kakFile", fs.createReadStream(tempFilePath));
    formData.append("peminjaman_id", state.data.peminjaman_id);
    formData.append("revisi", state.revisi ? "true" : "false"); // ⬅️ BARU

    const uploadResp = await axiosInstance.post("/kak", formData, {
      headers: formData.getHeaders(),
    });

    fs.unlinkSync(tempFilePath); // Hapus file lokal sementara

    if (uploadResp.status === 201 || uploadResp.status === 200) {
      await ctx.reply(
        "✅ *Dokumen berhasil diunggah!*\n\n" +
        "⏳ Tunggu persetujuan dari admin. Anda akan menerima notifikasi melalui Telegram.",
        { parse_mode: "Markdown" }
      );
    } else {
      await ctx.reply(
        "❌ Gagal upload dokumen. " + (uploadResp.data?.error || ""),
        { parse_mode: "Markdown" }
      );
    }

    if (state.revisi) {
      state.revisi = false;
      state.step = FLOW_STEPS.UPLOAD_KAK;
    } else {
      userState.delete(userId);
    }

  } catch (error) {
    console.error("Error onPinjamDocument:", error.response?.data || error);
    await ctx.reply("🚫 Gagal upload dokumen. Pastikan file Anda valid dan coba ulangi.");
  }

  return true;
}