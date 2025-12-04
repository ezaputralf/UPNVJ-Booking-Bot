// src/controllers/peminjaman/status_controller.js

import axios from "axios";
import dotenv from "dotenv";
import pkg from "@prisma/client";
import { formatDate, formatTime } from "../../utils/dateUtils.js";

dotenv.config();

const API_BASE_URL = process.env.API_BASE_URL;
const axiosInstance = axios.create({ baseURL: API_BASE_URL });
const { StatusPeminjaman, StatusDokumen } = pkg;

const ITEMS_PER_PAGE = 3;

const getErrorMessage = (error) =>
  error.response ? error.response.data : error.message;

const paginate = (items, page) => {
  const start = (page - 1) * ITEMS_PER_PAGE;
  const end = start + ITEMS_PER_PAGE;
  return items.slice(start, end);
};

export async function handleCekStatus(ctx) {
  try {
    const options = {
      reply_markup: {
        inline_keyboard: [
          [
            { text: "📋 Peminjaman Aktif", callback_data: "STATUS_ACTIVE_PAGE_1" },
            { text: "📚 Riwayat Peminjaman", callback_data: "STATUS_HISTORY_PAGE_1" }
          ]
        ]
      },
      parse_mode: "Markdown"
    };

    const message = "*Silakan pilih jenis status peminjaman:*";
    await ctx.reply(message, options);

  } catch (error) {
    console.error("Error handleCekStatus:", getErrorMessage(error));
    await ctx.reply("🚫 Terjadi kendala saat mengecek status peminjaman.");
  }
}

export async function handleActiveLoans(ctx, page = 1) {
  try {
    const response = await axiosInstance.get(`/peminjaman/status/${ctx.from.id}`);
    const { success, data } = response.data;
    if (!success) return ctx.reply("Gagal mengambil status peminjaman.");

    const activeLoans = data.filter(
      (loan) =>
        (loan.status === StatusPeminjaman.PENDING ||
         loan.status === StatusPeminjaman.APPROVED ||
         loan.status === StatusPeminjaman.WAITING) &&
        loan.status_akhir === null
    );

    if (!activeLoans.length) {
      return ctx.reply("❌ Anda tidak memiliki peminjaman aktif.");
    }

    const paginated = paginate(activeLoans, page);

    async function getAntreanKe(sarprasId, tgl_pinjam, jam_mulai, peminjamanId) {
      const antrean = await axiosInstance.get(`/peminjaman/antrean?sarpras_id=${sarprasId}&tanggal=${tgl_pinjam}`);
    
      const waitingList = antrean.data.data
        .filter(p => p.status === "WAITING")
        .sort((a, b) => new Date(a.jam_mulai) - new Date(b.jam_mulai));
    
      const index = waitingList.findIndex(p => p.peminjaman_id === peminjamanId);
      return index >= 0 ? index + 1 : null;
    }    

    for (const loan of paginated) {
      const tanggal = formatDate(new Date(loan.tgl_pinjam));
      const jamMulai = formatTime(new Date(loan.jam_mulai));
      const jamSelesai = formatTime(new Date(loan.jam_selesai));

      let statusBadge;
      switch (loan.status) {
        case StatusPeminjaman.PENDING:
          statusBadge = "⏳ PENDING\nMenunggu persetujuan admin.";
          break;
        case StatusPeminjaman.WAITING:
          statusBadge = "🕓 WAITING\nAntrean karena slot sedang diajukan peminjam lain.";
          break;
        case StatusPeminjaman.APPROVED:
          statusBadge = "✅ DISETUJUI";
          break;
        default:
          statusBadge = loan.status;
      }

      const dokKAK = loan.dokumen?.find((d) => d.jenis === "KAK");

      let message = `📅 ${tanggal} — ${jamMulai} - ${jamSelesai} WIB\n━━━━━━━━━━━━━━━━━━━━\n🏫 *${loan.sarpras?.nama_sarpras || "-"}*\n📌 *Status:* ${statusBadge}\n`;

      const inlineKeyboard = [[]];

      if (loan.status === StatusPeminjaman.PENDING) {
        if (!dokKAK) {
          message += `📥 *Belum Upload KAK!*\n`;
          inlineKeyboard[0].push({
            text: "📥 Upload KAK Sekarang",
            callback_data: `UPLOAD_KAK_BARU_${loan.peminjaman_id}`
          });
        } else {
          switch (dokKAK.status_dokumen) {
            case StatusDokumen.REVISI:
              message += `⚠️ *KAK Perlu Revisi!*\n`;
              inlineKeyboard[0].push({
                text: "📤 Upload KAK (Revisi)",
                callback_data: `UPLOAD_KAK_REVISI_${loan.peminjaman_id}`
              });
              break;
            case StatusDokumen.VALID:
              message += `📄 *KAK sudah diunggah & valid.*\n`;
              break;
            case StatusDokumen.DITOLAK:
              message += `❌ *KAK Ditolak.* Silakan hubungi admin.\n`;
              break;
            default:
              message += `❔ *Status dokumen tidak dikenali.*\n`;
          }
        }
      }  

      if (loan.status === StatusPeminjaman.WAITING) {
        const antreanKe = await getAntreanKe(loan.sarpras_id, loan.tgl_pinjam, loan.jam_mulai, loan.peminjaman_id);
        if (antreanKe) {
          message += `👥 *Antrean:* Posisi ke-${antreanKe} dalam daftar tunggu.\n`;
        }
      }      

      inlineKeyboard[0].push(
        { text: "🔍 Detail", callback_data: `DETAIL_LOAN_${loan.peminjaman_id}` },
        { text: "❌ Batalkan", callback_data: `CANCEL_LOAN_${loan.peminjaman_id}` }
      );

      await ctx.replyWithMarkdown(message, {
        reply_markup: { inline_keyboard: inlineKeyboard }
      });
    }

  } catch (error) {
    console.error("Error handleActiveLoans:", getErrorMessage(error));
    await ctx.reply("🚫 Terjadi kendala saat mengambil peminjaman aktif.");
  }
}

export async function renderLoanHistory(ctx, page = 1, edit = false) {
  try {
    const response = await axiosInstance.get(`/peminjaman/status/${ctx.from.id}`);
    const { success, data } = response.data;
    if (!success) return ctx.reply("Gagal mengambil riwayat peminjaman.");

    const historyLoans = data.filter(
      (loan) =>
        loan.status_akhir !== null ||
        (loan.status !== "PENDING" && loan.status !== "APPROVED" && loan.status !== "WAITING" && loan.status === "DITOLAK" || loan.status === "DIBATALKAN" || loan.status === "SELESAI")
    );

    if (!historyLoans.length) {
      return ctx.reply("📚 Anda belum memiliki riwayat peminjaman.");
    }

    const paginated = paginate(historyLoans, page);
    let message = `*Riwayat Peminjaman — Halaman ${page}*\n\n`;

    paginated.forEach((loan) => {
      const tanggal = formatDate(new Date(loan.tgl_pinjam));
      const jamMulai = formatTime(new Date(loan.jam_mulai));
      const jamSelesai = formatTime(new Date(loan.jam_selesai));
      const alasan = loan.alasan_pinjam?.trim() || "Tidak ada keperluan yang diisi.";

      let statusLabel = "-";

      if (loan.status_akhir === "SELESAI") {
        statusLabel = "Selesai";
      } else if (loan.status_akhir === "DIBATALKAN") {
        statusLabel = "Dibatalkan";
      } else if (loan.status_akhir === "DITOLAK") {
        statusLabel = "Ditolak";
      } else {
        switch (loan.status) {
          case "PENDING":
            statusLabel = "Pending";
            break;
          case "APPROVED":
            statusLabel = "Disetujui";
            break;
          case "WAITING":
            statusLabel = "Waiting";
            break;
          default:
            statusLabel = loan.status || "-";
        }
      }


      message += 
`Sarpras yang dipinjam: ${loan.sarpras?.nama_sarpras || "-"}
Tanggal Peminjaman: ${tanggal} — ${jamMulai} - ${jamSelesai} WIB
Keperluan: ${alasan}
📌 Status: ${statusLabel}

━━━━━━━━━━━━━━━━━━━
`;
    });

    const totalPage = Math.ceil(historyLoans.length / ITEMS_PER_PAGE);
    const inlineKeyboard = [];

    const navButtons = [];
    if (page > 1) navButtons.push({ text: "⬅️ Sebelumnya", callback_data: `STATUS_HISTORY_PAGE_${page - 1}` });
    if (page < totalPage) navButtons.push({ text: "➡️ Selanjutnya", callback_data: `STATUS_HISTORY_PAGE_${page + 1}` });
    if (navButtons.length) inlineKeyboard.push(navButtons);

    inlineKeyboard.push([
      { text: "📋 Lihat Peminjaman Aktif", callback_data: "STATUS_ACTIVE_PAGE_1" },
      { text: "🏠 Kembali ke Menu Utama", callback_data: "back_to_start" }
    ]);
    

    const markup = {
      parse_mode: "Markdown",
      reply_markup: { inline_keyboard: inlineKeyboard }
    };



    if (edit && ctx.update.callback_query?.message?.message_id) {
      await ctx.editMessageText(message, markup);
    } else {
      await ctx.replyWithMarkdown(message, markup);
    }

  } catch (error) {
    console.error("Error renderLoanHistory:", error.response?.data || error.message);
    await ctx.reply("🚫 Terjadi kendala saat mengambil riwayat peminjaman.");
  }
}

export async function handleLoanHistory(ctx, page = 1) {
  await renderLoanHistory(ctx, page, true);
}

export async function handleLoanDetail(ctx, peminjamanId) {
  try {
    const response = await axiosInstance.get(`/peminjaman/${peminjamanId}`);
    const { success, data } = response.data;
    if (!success || !data) return ctx.reply("❌ Data peminjaman tidak ditemukan.");

    const tanggal = formatDate(new Date(data.tgl_pinjam));
    const jamMulai = formatTime(new Date(data.jam_mulai));
    const jamSelesai = formatTime(new Date(data.jam_selesai));
    const statusFinal = data.status_akhir === "SELESAI" ? "Selesai" : data.status;
    let detail =
`📄 *Detail Peminjaman:*
━━━━━━━━━━━━━━━━━━━━
🏫 *${data.sarpras?.nama_sarpras || "-"}*
📅 ${tanggal} — ${jamMulai} - ${jamSelesai} WIB
📌 *Status:* ${statusFinal}
📝 *Alasan:* ${data.alasan_pinjam || "-"}
🏢 *Organisasi:* ${data.organisasi?.nama_organisasi || "-"}`;

    const dokKAK = data.dokumen?.find((d) => d.jenis === "KAK");
    if (dokKAK?.status_dokumen === "REVISI") {
      detail += `\n⚠️ *KAK Perlu Revisi!*\nCatatan: ${dokKAK.catatan_revisi || "-"}`;
      await ctx.replyWithMarkdown(detail, {
        reply_markup: {
          inline_keyboard: [[
            {
              text: "📤 Upload Ulang KAK",
              callback_data: `UPLOAD_KAK_REVISI_${data.peminjaman_id}`
            }
          ]]
        }
      });
      return;
    }

    await ctx.replyWithMarkdown(detail);

  } catch (error) {
    console.error("Error handleLoanDetail:", error.response?.data || error.message);
    await ctx.reply("🚫 Gagal menampilkan detail peminjaman.");
  }
}