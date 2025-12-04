-- CreateTable
CREATE TABLE `User` (
    `user_id` INTEGER NOT NULL AUTO_INCREMENT,
    `nama` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `no_hp` VARCHAR(191) NULL,
    `jenis_peminjam` ENUM('MAHASISWA', 'EKSTERNAL') NOT NULL,
    `identitas` VARCHAR(191) NOT NULL,
    `telegram_id` BIGINT NULL,
    `otp` VARCHAR(191) NULL,
    `otp_expires_at` DATETIME(3) NULL,
    `verifikasi` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `User_email_key`(`email`),
    UNIQUE INDEX `User_identitas_key`(`identitas`),
    UNIQUE INDEX `User_telegram_id_key`(`telegram_id`),
    PRIMARY KEY (`user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AdminUPNVJ` (
    `admin_id` INTEGER NOT NULL AUTO_INCREMENT,
    `NIP` VARCHAR(191) NOT NULL,
    `nama` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `password` VARCHAR(191) NOT NULL,
    `telegram_id` BIGINT NULL,

    UNIQUE INDEX `AdminUPNVJ_telegram_id_key`(`telegram_id`),
    PRIMARY KEY (`admin_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Message` (
    `category` VARCHAR(191) NOT NULL,
    `content` LONGTEXT NOT NULL,

    PRIMARY KEY (`category`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Sarpras` (
    `sarpras_id` INTEGER NOT NULL AUTO_INCREMENT,
    `nama_sarpras` VARCHAR(191) NOT NULL,
    `deskripsi` VARCHAR(191) NOT NULL,
    `lokasi` VARCHAR(191) NOT NULL,
    `kapasitas` INTEGER NOT NULL,
    `jenis` ENUM('AUDITORIUM', 'LAPANGAN', 'RUANG_RAPAT') NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`sarpras_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Organisasi` (
    `organisasi_id` INTEGER NOT NULL AUTO_INCREMENT,
    `nama_organisasi` VARCHAR(191) NOT NULL,

    PRIMARY KEY (`organisasi_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Peminjaman` (
    `peminjaman_id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `sarpras_id` INTEGER NOT NULL,
    `adminupnvj_id` INTEGER NOT NULL,
    `organisasi_id` INTEGER NOT NULL,
    `detail_organisasi` VARCHAR(191) NULL,
    `alasan_pinjam` VARCHAR(191) NOT NULL,
    `tgl_pengajuan` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `tgl_pinjam` DATETIME(3) NOT NULL,
    `jam_mulai` DATETIME(3) NOT NULL,
    `jam_selesai` DATETIME(3) NOT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'DITOLAK', 'DIBATALKAN', 'SELESAI', 'WAITING') NOT NULL DEFAULT 'PENDING',
    `status_akhir` ENUM('SELESAI', 'DIBATALKAN') NULL,
    `evaluasi_admin` LONGTEXT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`peminjaman_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DokumenPeminjaman` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `peminjaman_id` INTEGER NOT NULL,
    `jenis` VARCHAR(191) NOT NULL,
    `file_path` VARCHAR(191) NOT NULL,
    `tanggal_upload` DATETIME(3) NOT NULL,
    `status_dokumen` ENUM('VALID', 'REVISI', 'DITOLAK') NOT NULL DEFAULT 'VALID',
    `catatan_revisi` VARCHAR(191) NULL,
    `is_revisi` BOOLEAN NOT NULL DEFAULT false,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Alat` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nama_alat` VARCHAR(191) NOT NULL,
    `stok_total` INTEGER NOT NULL,
    `stok_tersedia` INTEGER NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PeminjamanAlat` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `peminjaman_id` INTEGER NOT NULL,
    `alat_id` INTEGER NOT NULL,
    `jumlah` INTEGER NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AuditLog` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `aksi` VARCHAR(191) NOT NULL,
    `detail` VARCHAR(191) NULL,
    `timestamp` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Peminjaman` ADD CONSTRAINT `Peminjaman_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `User`(`user_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Peminjaman` ADD CONSTRAINT `Peminjaman_sarpras_id_fkey` FOREIGN KEY (`sarpras_id`) REFERENCES `Sarpras`(`sarpras_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Peminjaman` ADD CONSTRAINT `Peminjaman_adminupnvj_id_fkey` FOREIGN KEY (`adminupnvj_id`) REFERENCES `AdminUPNVJ`(`admin_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Peminjaman` ADD CONSTRAINT `Peminjaman_organisasi_id_fkey` FOREIGN KEY (`organisasi_id`) REFERENCES `Organisasi`(`organisasi_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DokumenPeminjaman` ADD CONSTRAINT `DokumenPeminjaman_peminjaman_id_fkey` FOREIGN KEY (`peminjaman_id`) REFERENCES `Peminjaman`(`peminjaman_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PeminjamanAlat` ADD CONSTRAINT `PeminjamanAlat_peminjaman_id_fkey` FOREIGN KEY (`peminjaman_id`) REFERENCES `Peminjaman`(`peminjaman_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PeminjamanAlat` ADD CONSTRAINT `PeminjamanAlat_alat_id_fkey` FOREIGN KEY (`alat_id`) REFERENCES `Alat`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AuditLog` ADD CONSTRAINT `AuditLog_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `User`(`user_id`) ON DELETE RESTRICT ON UPDATE CASCADE;
