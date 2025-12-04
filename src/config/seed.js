import prisma from './db.js';
import { JenisPeminjam, JenisSarpras, StatusPeminjaman } from '@prisma/client';

async function main() {
  // 1. Dummy Users
  await prisma.user.createMany({
    data: [
      {
        nama: "Alief Ezaputra",
        email: "2110511087@mahasiswa.upnvj.ac.id",
        no_hp: "081234567891",
        jenis_peminjam: JenisPeminjam.MAHASISWA,
        identitas: "2110511087",
        telegram_id: null
      },
      {
        nama: "Farid Thirafi",
        email: "2110511121@mahasiswa.upnvj.ac.id",
        no_hp: "081298765432",
        jenis_peminjam: JenisPeminjam.MAHASISWA,
        identitas: "2",
        telegram_id: null
      },
      {
        nama: "Farid Widhy Asee",
        email: "2110511083@mahasiswa.upnvj.ac.id",
        no_hp: "082112345678",
        jenis_peminjam: JenisPeminjam.MAHASISWA,
        identitas: "2110511083",
        telegram_id: null
      }
    ],
    skipDuplicates: true
  });
  console.log("✅ Dummy Users created.");

  // 2. Admin
  await prisma.adminUPNVJ.create({
    data: {
      NIP: "196501011990",
      nama: "Admin UPNVJ",
      email: "admin@upnvj.ac.id",
      password: "hashed_password",
      telegram_id: 111222333
    }
  });
  console.log("✅ Dummy Admin created.");

  // 3. Organisasi
  await prisma.organisasi.createMany({
    data: [
      { nama_organisasi: "BEM Universitas" },
      { nama_organisasi: "BEM Fakultas" },
      { nama_organisasi: "Himpunan Mahasiswa" },
      { nama_organisasi: "Unit Kegiatan Mahasiswa" },
      { nama_organisasi: "Kelompok Studi Mahasiswa" },
      { nama_organisasi: "Lainnya" }
    ],
    skipDuplicates: true
  });
  console.log("✅ Dummy Organisasi created.");

  // 4. Sarpras
  await prisma.sarpras.createMany({
    data: [
      {
        nama_sarpras: "Auditorium Bhineka Tunggal Ika",
        deskripsi: "Auditorium utama untuk kegiatan resmi universitas.​",
        lokasi: "Gedung Rektorat, Lantai 4",
        kapasitas: 400,
        jenis: JenisSarpras.AUDITORIUM
      },
      {
        nama_sarpras: "Auditorium Wahidin Sudirohusodo",
        deskripsi: "Digunakan untuk kegiatan akademik dan non-akademik berskala besar",
        lokasi: "Gedung FK Wahidin Sudirohusodo, Lantai 3",
        kapasitas: 200,
        jenis: JenisSarpras.AUDITORIUM
      },
      {
        nama_sarpras: "Auditorium Wahidin Sudirohusodo",
        deskripsi: "igunakan untuk kegiatan akademik",
        lokasi: "Gedung MERCe, Fakultas Kedoketran UPNVJ Kampus LIMO, Lantai 8",
        kapasitas: 100,
        jenis: JenisSarpras.AUDITORIUM
      },
      {
        nama_sarpras: "Ruang Rapat Nusantara 1",
        deskripsi: "Digunakan untuk rapat dan seminar",
        lokasi: "Gedung Rektorat, Lantai 3",
        kapasitas: 50,
        jenis: JenisSarpras.RUANG_RAPAT
      },
      {
        nama_sarpras: "Ruang Rapat Nusantara 2",
        deskripsi: "Digunakan untuk rapat dan seminar",
        lokasi: "Gedung Rektorat, Lantai 3",
        kapasitas: 20,
        jenis: JenisSarpras.RUANG_RAPAT
      },
      {
        nama_sarpras: "Ruang Rapat Nusantara 3",
        deskripsi: "Digunakan untuk rapat dan seminar",
        lokasi: "Gedung Rektorat, Lantai 3",
        kapasitas: 20,
        jenis: JenisSarpras.RUANG_RAPAT
      },
      {
        nama_sarpras: "Lapangan Olahraga Pondok Labu",
        deskripsi: "Lapangan olahraga outdoor untuk kegiatan olahraga mahasiswa.",
        lokasi: "Kampus Pondok Labu, Jakarta Selatan",
        kapasitas: 50,
        jenis: JenisSarpras.LAPANGAN
      },
      {
        nama_sarpras: "Lapangan Olahraga Kampus LIMO",
        deskripsi: "Lapangan yang dapat digunakan untuk berbagai jenis olahraga seperti tenis, basket, dan futsal.",
        lokasi: "Kampus Pondok Labu, Jakarta Selatan",
        kapasitas: 50,
        jenis: JenisSarpras.LAPANGAN
      },
      {
        nama_sarpras: "Lapangan Upacara Pondok Labu",
        deskripsi: "Lapangan Utama untuk kegiatan upacara & festival",
        lokasi: "Kampus Pondok Labu, Jakarta Selatan",
        kapasitas: 500,
        jenis: JenisSarpras.LAPANGAN
      }
    ],
    skipDuplicates: true
  });
  console.log("✅ Dummy Sarpras created.");

  // 5. Alat
  await prisma.alat.createMany({
    data: [
      { nama_alat: "Tenda", stok_total: 8, stok_tersedia: 8 },
      { nama_alat: "Kursi", stok_total: 100, stok_tersedia: 100 },
      { nama_alat: "Meja Lipat", stok_total: 50, stok_tersedia: 50 },
      { nama_alat: "Proyektor", stok_total: 8, stok_tersedia: 8 },
      { nama_alat: "Sound System Kecil", stok_total: 2, stok_tersedia: 2 },
      { nama_alat: "Sound System Besar", stok_total: 1, stok_tersedia: 1 },
      { nama_alat: "Tripod Screen Proyektor", stok_total: 3, stok_tersedia: 3 },
      { nama_alat: "Kipas Angin Besar", stok_total: 3, stok_tersedia: 3 }
    ],
    skipDuplicates: true
  });
  console.log("✅ Dummy Alat created.");

  // 6. Peminjaman Dummy
  const peminjaman1 = await prisma.peminjaman.create({
    data: {
      user: { connect: { user_id: 1 } },
      sarpras: { connect: { sarpras_id: 1 } },
      adminUPNVJ: { connect: { admin_id: 1 } },
      organisasi: { connect: { organisasi_id: 3 } },
      detail_organisasi: "HIMA Manajemen",
      alasan_pinjam: "Untuk kegiatan seminar",
      tgl_pengajuan: new Date("2025-02-05T08:00:00Z"),
      tgl_pinjam: new Date("2025-02-10T08:00:00Z"),
      jam_mulai: new Date("2025-02-10T08:00:00Z"),
      jam_selesai: new Date("2025-02-10T10:00:00Z"),
      status: StatusPeminjaman.PENDING
    }
  });
  console.log("✅ Dummy Peminjaman 1 created.");

  // 7. PeminjamanAlat
  await prisma.peminjamanAlat.createMany({
    data: [
      { peminjaman_id: peminjaman1.peminjaman_id, alat_id: 1, jumlah: 5 },
      { peminjaman_id: peminjaman1.peminjaman_id, alat_id: 2, jumlah: 20 }
    ]
  });
  console.log("✅ Dummy PeminjamanAlat created.");

  // 8. Audit Log
  await prisma.auditLog.createMany({
    data: [
      {
        user_id: 1,
        aksi: "Pengajuan Peminjaman",
        detail: "User mengajukan peminjaman auditorium"
      },
      {
        user_id: 1,
        aksi: "Upload KAK",
        detail: "KAK berhasil diunggah"
      }
    ]
  });
  console.log("✅ Dummy AuditLog created.");
}

main()
  .then(() => {
    console.log("🎉 Seeding selesai tanpa error.");
    return prisma.$disconnect();
  })
  .catch(async (err) => {
    console.error("❌ Seeding error:", err);
    await prisma.$disconnect();
    process.exit(1);
  });