// src/handlers/callback_handler.js

import dotenv from "dotenv";
import axiosInstance from "../utils/axiosConfig.js";
import prisma from "../config/db.js";
import { startPinjamFlow, onPinjamCallback, FLOW_STEPS } from "../controllers/peminjaman/pinjamFlow.js";
import { formatBookingList } from "../utils/booking_formatter.js";
import { formatDate, formatTime } from "../utils/dateUtils.js";
import {
  handleCekStatus,
  handleActiveLoans,
  handleLoanHistory,
  handleLoanDetail,
} from "../controllers/peminjaman/status_controller.js";
dotenv.config();
/**
 * Register semua callback handler
 */
export function registerCallbackHandlers(bot, botController, userState) {

  /* ========================================================================
     HANDLER: Detail Sarpras & Kembali ke Daftar Sarpras
  ======================================================================== */
  bot.action(/detail_(.+)/, (ctx) => botController.handleDetailSarpras(ctx));
  bot.action("back_to_list", (ctx) => botController.handleListSarpras(ctx));

  /* ========================================================================
     HANDLER: Flow Peminjaman (PINJAM)
  ======================================================================== */
  const pinjamCallbackPatterns = [
    /PINJAM_SARPRAS_(.+)/,
    /PILIH_ORGANISASI_(.+)/,
    "PINJAM",
    "PINJAM_CONFIRM",
    "PINJAM_EDIT",
    "PINJAM_PILIH_ALAT",     // ✅ Tambahkan ini
    "PINJAM_SKIP_ALAT"       // ✅ Tambahkan ini
  ];  

  for (const pattern of pinjamCallbackPatterns) {
    bot.action(pattern, (ctx) => onPinjamCallback(ctx));
  }  

  bot.action(/PILIH_ALAT_(\d+)/, (ctx) => onPinjamCallback(ctx));
  bot.action("ANTRE_WAITING_CONFIRM", (ctx) => onPinjamCallback(ctx));
  bot.action("GANTI_SARPRAS", (ctx) => onPinjamCallback(ctx));
  

  /* ========================================================================
     HANDLER: Menu Panduan, FAQ, Syarat, Peraturan (Dynamic Message)
  ======================================================================== */
  const infoMenuMappings = {
    menu_panduan: "panduan",
    menu_faq: "faq",
    menu_syarat: "syarat",
    menu_peraturan: "peraturan"
  };

  for (const [callbackData, category] of Object.entries(infoMenuMappings)) {
    bot.action(callbackData, async (ctx) => {
      await ctx.answerCbQuery();
      await botController.sendInformasi(ctx, category);
    });
  }

  /* ========================================================================
     HANDLER: Kembali ke Menu Utama
  ======================================================================== */
  bot.action("back_to_start", async (ctx) => {
    await ctx.answerCbQuery();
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
        await ctx.telegram.sendMessage(
          ctx.chat.id,
          `👋 *Halo ${user.nama}!* Selamat datang kembali di *Layanan Peminjaman Sarpras* UPNVJ.\n\n` +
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
  
          await ctx.telegram.sendMessage(ctx.chat.id,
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
  
        const peminjamanBelumKAK = peminjamanList.find(p =>
          p.status === "PENDING" &&
          !(p.dokumen?.some(d => d.jenis === "KAK"))
        );
  
        if (peminjamanBelumKAK) {
          const { nama_sarpras } = peminjamanBelumKAK.sarpras;
          const tglPinjam = new Date(peminjamanBelumKAK.tgl_pinjam);
          const jamMulai = new Date(peminjamanBelumKAK.jam_mulai);
          const jamSelesai = new Date(peminjamanBelumKAK.jam_selesai);
  
          await ctx.telegram.sendMessage(ctx.chat.id,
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
      console.error("Error pada back_to_start:", error);
      await ctx.reply("🚫 Terjadi kesalahan internal. Silakan coba lagi nanti.");
    }
  });  

  /* ========================================================================
   HANDLER: Filter Status Booking Sarpras
======================================================================== */
bot.action(/filter_(approved|pending|waiting|all)_(\d+)/, async (ctx) => {
  try {
    await ctx.answerCbQuery();
    const [, status, sarprasId] = ctx.match;

    const res = await axiosInstance.get("/sarpras/detail");
    const selected = res.data.sarpras.find(s => String(s.sarpras_id) === sarprasId);
    if (!selected) return ctx.reply("Sarpras tidak ditemukan.");

    const { text, totalPage } = formatBookingList(selected, status, 1);

    const deskripsiSarpras =
      `🏢 *${selected.nama_sarpras}*\n` +
      `📍 Lokasi: ${selected.lokasi || "-"}\n` +
      `👥 Kapasitas: ${selected.kapasitas || "-"} orang\n` +
      `📝 Deskripsi: ${selected.deskripsi || "Belum ada deskripsi"}\n\n`;

    const statusLabelMap = {
      approved: "✅ Disetujui",
      pending: "⏳ Pending",
      waiting: "🕓 Antrean",
      all: "🔄 Semua"
    };

    const newMarkup = {
      inline_keyboard: [
        [
          { text: "✅ Disetujui", callback_data: `filter_approved_${sarprasId}` },
          { text: "⏳ Pending", callback_data: `filter_pending_${sarprasId}` },
          { text: "🕓 Antrean", callback_data: `filter_waiting_${sarprasId}` },
          { text: "🔄 Semua", callback_data: `filter_all_${sarprasId}` }
        ],
      ]
    };

    if (totalPage > 1) {
      newMarkup.inline_keyboard.push([
        { text: "➡ Selanjutnya", callback_data: `page_2_status_${status}_${sarprasId}` }
      ]);
    }

    newMarkup.inline_keyboard.push([
      { text: "⬅️ Kembali ke Daftar Sarpras", callback_data: "back_to_list" }
    ]);

    const finalText =
      deskripsiSarpras +
      `📋 *Jadwal Peminjaman — ${statusLabelMap[status]}*\n\n${text}`;

    const currentText = ctx.update.callback_query.message.text;
    if (currentText.trim() === finalText.trim()) {
      await ctx.answerCbQuery("✅ Data sudah ditampilkan.");
      return;
    }

    await ctx.editMessageText(finalText, {
      parse_mode: "Markdown",
      reply_markup: newMarkup,
    });

  } catch (error) {
    if (!(error.response?.description?.includes('message is not modified'))) {
      console.error("Error filter sarpras:", error);
    }
    await ctx.answerCbQuery("❌ Terjadi kesalahan kecil.");
  }
});


/* ========================================================================
   HANDLER: Status Peminjaman Aktif & Riwayat
======================================================================== */
bot.action(/^STATUS_ACTIVE_PAGE_(\d+)/, async (ctx) => {
  const page = parseInt(ctx.match[1], 10);
  await botController.handleActiveLoans(ctx, page);
});

bot.action(/^STATUS_HISTORY_PAGE_(\d+)/, async (ctx) => {
  const page = parseInt(ctx.match[1], 10);
  await botController.handleLoanHistory(ctx, page);
});

/* ========================================================================
   HANDLER: Detail dan Pembatalan Peminjaman
======================================================================== */
bot.action(/^DETAIL_LOAN_(\d+)/, async (ctx) => {
  const peminjamanId = ctx.match[1];
  await botController.handleLoanDetail(ctx, peminjamanId);
});

bot.action(/^CANCEL_LOAN_(\d+)/, async (ctx) => {
  const peminjamanId = ctx.match[1];

  try {
    // 🔥 Ambil data pinjaman biar kita bisa tampilkan info lengkap
    const response = await axiosInstance.get(`/peminjaman/${peminjamanId}`);
    const { success, data } = response.data;

    if (!success || !data) {
      await ctx.answerCbQuery("❌ Data peminjaman tidak ditemukan.");
      return;
    }

    // 🔥 Format teks konfirmasi
    const tanggal = new Date(data.tgl_pinjam).toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
    const jamMulai = new Date(data.jam_mulai).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
    const jamSelesai = new Date(data.jam_selesai).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });

    const message =
`❓ Apakah Anda yakin ingin membatalkan peminjaman berikut?

🏫 Sarpras: ${data.sarpras?.nama_sarpras || "-"}
📅 Tanggal: ${tanggal}
⏰ Waktu: ${jamMulai} - ${jamSelesai} WIB
🆔 ID Peminjaman: ${peminjamanId}

Silakan ketik alasan pembatalan Anda di bawah ini.`;

    // 🔥 Kirim pesan konfirmasi
    await ctx.reply(message, { parse_mode: "Markdown" });

    // 🔥 Set state untuk menangkap alasan
    userState.set(ctx.from.id, { flow: "cancelLoan", loanId: peminjamanId });

    await ctx.answerCbQuery();

  } catch (error) {
    console.error("Error cancel handler:", error.response?.data || error.message);
    await ctx.answerCbQuery("🚫 Gagal mengambil data peminjaman.");
  }
});

/* ========================================================================
   HANDLER: Upload Ulang KAK
======================================================================== */
bot.action(/^UPLOAD_KAK_REVISI_(\d+)/, async (ctx) => {
  const peminjamanId = ctx.match[1];

  try {
    await ctx.answerCbQuery();

    // ✅ Tandai state user untuk upload ulang KAK
    userState.set(ctx.from.id, {
      flow: "pinjam",
      step: "UPLOAD_KAK",
      revisi: true,
      data: {
        peminjaman_id: peminjamanId
      }
    });

    // ✅ Kirim instruksi upload ulang
    await ctx.reply(
      "📤 Silakan upload ulang file *KAK* Anda.\nFormat: PDF.\nMaksimal ukuran: 1MB.",
      { parse_mode: "Markdown" }
    );

  } catch (error) {
    console.error("Error handler upload ulang KAK:", error);
    await ctx.answerCbQuery("❌ Gagal memulai upload ulang KAK.");
  }
});

bot.action("show_alat_list", async (ctx) => {
  try {
    const today = new Date().toISOString().split("T")[0];
    const res = await axiosInstance.get(`/alat/tersedia/${today}`);
    const alatList = res.data?.data || [];

    if (!alatList.length) {
      await ctx.answerCbQuery("Tidak ada alat yang tersedia.");
      return;
    }

    let text = "🧰 *Daftar Alat Tersedia Hari Ini:*\n\n";
    for (const alat of alatList) {
      const sisa = alat.stok_dinamis;
      const total = alat.stok_total;
      const emoji = sisa > 0 ? "✅" : "❌";
      const status = sisa > 0
        ? `tersedia *${sisa} dari ${total}* unit`
        : `*habis* saat ini`;

      text += `${emoji} ${alat.nama_alat} — ${status}\n`;
    }

    await ctx.reply(text, { parse_mode: "Markdown" });
    await ctx.answerCbQuery();

  } catch (error) {
    console.error("Error show_alat_list:", error);
    await ctx.reply("❌ Gagal mengambil data alat.");
  }
});


/* ========================================================================
   HANDLER: Upload KAK Baru (Peminjaman PENDING yang belum upload KAK)
======================================================================== */
bot.action(/^UPLOAD_KAK_BARU_(\d+)/, async (ctx) => {
  const peminjamanId = ctx.match[1];

  try {
    await ctx.answerCbQuery();

    // ✅ Tandai state user untuk upload KAK awal
    userState.set(ctx.from.id, {
      flow: "pinjam",
      step: "UPLOAD_KAK",
      revisi: false,
      data: {
        peminjaman_id: parseInt(peminjamanId)
      }
    });

    // ✅ Kirim instruksi upload
    await ctx.reply(
      "📥 Silakan upload file *KAK* Anda.\nFormat: PDF.\nIsi harus mencakup *Surat Pengajuan* dan *Disposisi dari Fakultas/Kemahasiswaan*.\n\nUkuran maksimal 1MB.",
      { parse_mode: "Markdown" }
    );

  } catch (error) {
    console.error("Error handler upload KAK baru:", error);
    await ctx.answerCbQuery("❌ Gagal memulai upload dokumen KAK.");
  }
});

bot.action("GANTI_SARPRAS", async (ctx) => {
  const state = userState.get(ctx.from.id);
  userState.set(ctx.from.id, {
    flow: "pinjam",
    step: FLOW_STEPS.ASK_CAPACITY,
    data: {}
  });

  await ctx.editMessageText("🔁 Silakan masukkan kembali jumlah kapasitas yang dibutuhkan.");
  await ctx.answerCbQuery();
});

bot.action("UBAH_WAKTU", async (ctx) => {
  const state = userState.get(ctx.from.id);
  state.step = FLOW_STEPS.ASK_TANGGAL_WAKTU;

  await ctx.editMessageText("🕓 Silakan ketik ulang tanggal dan jam peminjaman yang berbeda.");
  await ctx.answerCbQuery();

});

}


