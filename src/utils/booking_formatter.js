import { format, isToday, isTomorrow, parseISO } from "date-fns";
import { id } from "date-fns/locale";

/**
 * Format daftar booking sarpras.
 * @returns {Object} { text, totalPage }
 */
export function formatBookingList(sarpras, status = "all", page = 1, perPage = 5) {
  const bookings = sarpras.peminjaman || [];

  const statusEnumMap = {
    pending: "PENDING",
    approved: "APPROVED",
    waiting: "WAITING"
  };

  const filtered = status === "all"
    ? bookings
    : bookings.filter(b => b.status === statusEnumMap[status]);

  const sorted = [...filtered].sort((a, b) => new Date(a.tgl_pinjam) - new Date(b.tgl_pinjam));
  const start = (page - 1) * perPage;
  const paged = sorted.slice(start, start + perPage);

  const statusMap = {
    APPROVED: "✅ Disetujui",
    PENDING: "⏳ Pending",
    WAITING: "🕓 Antrean",
    REJECTED: "❌ Ditolak",
    CANCELLED: "🚫 Dibatalkan"
  };

  const filterTitleMap = {
    all: "📄 Menampilkan *semua* peminjaman aktif:",
    approved: "✅ Menampilkan peminjaman yang *disetujui*:",
    pending: "⏳ Menampilkan peminjaman yang *pending*:",
    waiting: "🕓 Menampilkan peminjaman yang *dalam antrean*:"
  };

  if (filtered.length === 0) {
    return {
      text: `${filterTitleMap[status] || "📄 Menampilkan data:"}\n\n📭 Tidak ada data peminjaman ditemukan.`,
      totalPage: 0
    };
  }

  const list = paged.map(b => {
    const tanggal = new Date(b.tgl_pinjam).toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
    const jamMulai = new Date(b.jam_mulai).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
    const jamSelesai = new Date(b.jam_selesai).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });

    return (
      `📅 ${tanggal} — ${jamMulai} - ${jamSelesai} WIB\n` +
      `🏢 Organisasi: ${b.detail_organisasi || "-"}\n` +
      `📝 Keperluan: ${b.alasan_pinjam || "-"}\n` +
      `📌 Status: ${statusMap[b.status.toUpperCase()] || b.status}\n` +
      `━━━━━━━━━━━━━━━━━━━`
    );
  });

  return {
    text: `${filterTitleMap[status] || "📄 Menampilkan data:"}\n\n` + list.join("\n"),
    totalPage: Math.ceil(filtered.length / perPage)
  };
}