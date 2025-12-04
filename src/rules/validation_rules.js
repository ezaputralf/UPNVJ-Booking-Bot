import axios from "axios";
import { PrismaClient, StatusPeminjaman } from "@prisma/client";
import { parseDateTime, toDateOnlyUTC } from "../utils/dateUtils.js";

const prisma = new PrismaClient();
const API_BASE_URL = process.env.API_BASE_URL || "http://localhost:3000";
const axiosInstance = axios.create({ baseURL: API_BASE_URL });

/* =========================================================================
   1. VALIDASI TANGGAL BOOKING
   - Format tanggal
   - Tidak boleh di masa lalu
=========================================================================== */
export function validateTanggalBooking(tanggal, batasHariMinimal = 7) {
  const pattern = /^\d{4}-\d{2}-\d{2}$/;
  if (!pattern.test(tanggal)) return "Format tanggal tidak valid. Gunakan format YYYY-MM-DD.";

  const inputDate = new Date(tanggal);
  inputDate.setHours(0, 0, 0, 0);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const batasMinimal = new Date(today);
  batasMinimal.setDate(today.getDate() + batasHariMinimal);

  const batasMaksimal = new Date(today);
  batasMaksimal.setFullYear(today.getFullYear() + 1);

  if (inputDate < today) return "Tanggal peminjaman tidak boleh di masa lalu.";
  if (inputDate < batasMinimal) {
    return `Pengajuan peminjaman harus dilakukan minimal ${batasHariMinimal} hari sebelum tanggal acara.`;
  }
  if (inputDate > batasMaksimal) {
    return "Tanggal peminjaman tidak boleh lebih dari 1 tahun ke depan.";
  }

  return "";
}

/* =========================================================================
   2. VALIDASI WAKTU PEMINJAMAN
   - Format waktu
   - Interval waktu
   - Durasi minimal
   - Jam operasional kampus (07:30 - 16:00)
=========================================================================== */
export function validateWaktuPeminjaman(jamMulai, jamSelesai) {
  const errors = [];

  const pattern = /^([01]\d|2[0-3]):([0-5]\d)$/;
  if (!pattern.test(jamMulai)) errors.push("Format jam mulai tidak valid (HH:MM).");
  if (!pattern.test(jamSelesai)) errors.push("Format jam selesai tidak valid (HH:MM).");

  const [h1, m1] = jamMulai.split(":").map(Number);
  const [h2, m2] = jamSelesai.split(":").map(Number);
  const start = h1 * 60 + m1;
  const end = h2 * 60 + m2;

  if (start >= end) errors.push("Jam mulai harus lebih awal daripada jam selesai.");
  if ((end - start) <= 30) errors.push("Durasi peminjaman minimal 30 menit.");

  const operationalStart = 7 * 60 + 30;
  const operationalEnd = 16 * 60;
  if (start < operationalStart || end > operationalEnd) {
    errors.push("Waktu peminjaman harus dalam jam operasional kampus (07:30 - 16:00 WIB).");
  }

  return errors.join(" ");
}

/* =========================================================================
   3. VALIDASI KONFLIK JADWAL PEMINJAMAN
=========================================================================== */
export async function detectConflictType(sarprasId, tanggal, jamMulai, jamSelesai, prismaOverride = prisma) {
  try {
    const start = parseDateTime(tanggal, jamMulai);
    const end = parseDateTime(tanggal, jamSelesai);
    const dateOnly = toDateOnlyUTC(tanggal);

    const approved = await prismaOverride.peminjaman.findFirst({
      where: {
        sarpras_id: Number(sarprasId),
        tgl_pinjam: dateOnly,
        status: StatusPeminjaman.APPROVED,
        status_akhir: null,
        OR: [
          { jam_mulai: { lte: start }, jam_selesai: { gte: start } },
          { jam_mulai: { lte: end }, jam_selesai: { gte: end } },
          { jam_mulai: { gte: start }, jam_selesai: { lte: end } }
        ]
      }
    });
    if (approved) return "APPROVED_BLOCK";

    const pending = await prismaOverride.peminjaman.findFirst({
      where: {
        sarpras_id: Number(sarprasId),
        tgl_pinjam: dateOnly,
        status: { in: [StatusPeminjaman.PENDING, StatusPeminjaman.WAITING] },
        status_akhir: null,
        OR: [
          { jam_mulai: { lte: start }, jam_selesai: { gte: start } },
          { jam_mulai: { lte: end }, jam_selesai: { gte: end } },
          { jam_mulai: { gte: start }, jam_selesai: { lte: end } }
        ]
      },
      orderBy: { peminjaman_id: "asc" }
    });

    if (pending) return "BENTROK";
    return "TIDAK_ADA";
  } catch (err) {
    console.error("❌ Error saat cek konflik peminjaman:", err);
    return "ERROR";
  }
}


/* =========================================================================
   4. VALIDASI FILE KAK (ukuran dan format)
=========================================================================== */
export function validateKAKFile(mimeType, fileSize) {
  if (mimeType !== "application/pdf") return "❌ Format file tidak valid. Harus PDF.";
  if (fileSize > 1024 * 1024) return "❌ Ukuran file melebihi 1MB.";
  return null;
}

export function fileFilterRule(req, file, cb) {
  if (!file.originalname.match(/\.pdf$/i)) {
    return cb(new Error("Hanya file PDF yang diperbolehkan."), false);
  }
  cb(null, true);
}

/* =========================================================================
   5. VALIDASI TENGGAT UPLOAD KAK
=========================================================================== */
export function validateKAKDeadline(tglPengajuan, currentDate = new Date(), batasHari = 7) {
  const deadline = new Date(tglPengajuan);
  deadline.setDate(deadline.getDate() + batasHari);
  return currentDate > deadline
    ? `Dokumen KAK belum dikirim dalam waktu ${batasHari} hari. Pemesanan dapat dibatalkan.`
    : "";
}

/* =========================================================================
   6. VALIDASI PEMBATALAN (minimal 3 hari sebelum acara)
=========================================================================== */
export function applyCancellationRules(tglPinjam, hariMinimal = 3) {
  const tanggalAcara = new Date(tglPinjam);
  const batas = new Date();
  batas.setDate(batas.getDate() + hariMinimal);

  if (tanggalAcara <= batas) {
    return {
      canCancel: false,
      message: `Peminjaman tidak bisa dibatalkan karena akan dilaksanakan kurang dari ${hariMinimal} hari lagi.`
    };
  }
  return { canCancel: true, message: "" };
}

/* =========================================================================
   7. VALIDASI NIM MAHASISWA
=========================================================================== */
const NIM_LENGTH = 10;
const MIN_ANGKATAN = 21;
const MAX_ANGKATAN = 24;

const prodiMap = {
  "101": "D3 Perbankan dan Keuangan", "102": "D3 Akuntansi",
  "111": "S1 Manajemen", "112": "S1 Akuntansi", "113": "S1 Ekonomi Pembangunan",
  "114": "S1 Ekonomi Syariah", "211": "S1 Kedokteran", "212": "S1 Farmasi",
  "311": "S1 Teknik Mesin", "312": "S1 Teknik Industri", "313": "S1 Teknik Perkapalan", "314": "S1 Teknik Elektro",
  "411": "S1 Ilmu Komunikasi", "412": "S1 Hubungan Internasional", "413": "S1 Ilmu Politik", "414": "S1 Sains Informasi",
  "501": "D3 Sistem Informasi", "511": "S1 Informatika", "512": "S1 Sistem Informasi",
  "611": "S1 Hukum", "701": "D3 Keperawatan", "702": "D3 Fisioterapi",
  "711": "S1 Ilmu Keperawatan", "713": "S1 Kesehatan Masyarakat", "714": "S1 Ilmu Gizi"
};

export function validateNIMMahasiswa(nim) {
  const errors = [];

  if (!/^\d+$/.test(nim)) errors.push("NIM harus berupa angka.");
  if (nim.length !== NIM_LENGTH) errors.push("NIM harus 10 digit.");

  if (nim.length >= 7 && !prodiMap[nim.slice(4, 7)]) {
    errors.push(`Kode prodi '${nim.slice(4, 7)}' tidak dikenal.`);
  }

  if (nim.length >= 2) {
    const angkatan = parseInt(nim.slice(0, 2), 10);
    if (angkatan < MIN_ANGKATAN || angkatan > MAX_ANGKATAN) {
      errors.push(`Angkatan hanya diperbolehkan antara ${MIN_ANGKATAN + 2000} dan ${MAX_ANGKATAN + 2000}.`);
    }
  }

  return { valid: errors.length === 0, errors };
}

/* =========================================================================
   8. VALIDASI ALAT TAMBAHAN
=========================================================================== */
export async function validateStokAlat(alatList, tanggal) {
  try {
    const res = await axios.get(`${process.env.API_BASE_URL || "http://localhost:3000"}/alat/tersedia/${tanggal}`);
    const dbAlat = res.data?.data || [];

    for (const item of alatList) {
      const alat = dbAlat.find(a => a.id === item.alat_id);
      const nama = alat?.nama_alat || `Alat ID ${item.alat_id}`;
      const stok = typeof alat?.stok_dinamis === "number" ? alat.stok_dinamis : 0;

      if (!alat || stok < item.jumlah) {
        return `❌ Stok alat *${nama}* tidak mencukupi.\n📦 Tersedia: ${stok}, diminta: ${item.jumlah}`;
      }
    }

    return null;
  } catch (err) {
    console.error("❌ Error saat validasi stok alat:", err.message);
    return "Terjadi kesalahan saat mengecek stok alat.";
  }
}

export function validateJumlahAlatInput(input, stokTersedia, existing = 0, namaAlat = "") {
  // Validasi agar input hanya angka (tanpa huruf/simbol)
  if (!/^\d+$/.test(input)) {
    return { valid: false, error: "❌ Masukkan hanya angka tanpa simbol atau huruf." };
  }

  const jumlah = parseInt(input, 10);
  if (jumlah <= 0) {
    return { valid: false, error: "❌ Jumlah tidak valid. Masukkan angka lebih dari 0." };
  }

  if (jumlah + existing > stokTersedia) {
    return {
      valid: false,
      error: `⚠️ Stok tidak cukup untuk *${namaAlat}*.\nTersedia: ${stokTersedia}.\nSudah ditambahkan: ${existing}.`
    };
  }

  return { valid: true, value: jumlah };
}

/* =========================================================================
   9. PARSING TANGGAL NATURAL
=========================================================================== */
export function parseNaturalDateInput(inputText) {
  const match = inputText.match(/^\s*(\d{1,2})\s+([A-Za-z]+)\s+(\d{4}),\s*(\d{2}:\d{2})-(\d{2}:\d{2})\s*$/);
  if (!match) return { error: "Format tidak valid. Contoh: 5 Mei 2025, 09:00-15:00" };

  const [ , day, monthStr, year, jamMulai, jamSelesai ] = match;
  const bulanMap = {
    januari: 0, februari: 1, maret: 2, april: 3, mei: 4, juni: 5,
    juli: 6, agustus: 7, september: 8, oktober: 9, november: 10, desember: 11
  };
  const bulan = bulanMap[monthStr.toLowerCase()];
  if (bulan === undefined) return { error: "Nama bulan tidak dikenali. Gunakan bulan Indonesia." };

  const tanggal = `${year}-${String(bulan + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { tanggal, jamMulai, jamSelesai };
}

/* =========================================================================
   10. PEMINJAMAN AKTIF & EXPIRED
=========================================================================== */
export async function checkActiveLoanLimit(prisma, user_id, max = 2) {
  const today = new Date();
  const aktif = await prisma.peminjaman.findMany({
    where: {
      user_id,
      status: { in: [StatusPeminjaman.PENDING, StatusPeminjaman.APPROVED] },
      status_akhir: null,
      tgl_pinjam: { gte: today }
    }
  });
  return aktif.length >= max;
}

export function isPeminjamanExpired(jam_selesai) {
  return new Date(jam_selesai) < new Date();
}

