/*
  Warnings:

  - You are about to alter the column `jenis` on the `DokumenPeminjaman` table. The data in that column could be lost. The data in that column will be cast from `VarChar(191)` to `Enum(EnumId(4))`.
  - A unique constraint covering the columns `[NIP]` on the table `AdminUPNVJ` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE `DokumenPeminjaman` MODIFY `jenis` ENUM('KAK', 'SURAT_DISPOSISI', 'PEMBATALAN') NOT NULL;

-- AlterTable
ALTER TABLE `Peminjaman` MODIFY `alasan_pinjam` TEXT NOT NULL;

-- AlterTable
ALTER TABLE `PeminjamanAlat` MODIFY `jumlah` INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE `Sarpras` MODIFY `deskripsi` TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX `AdminUPNVJ_NIP_key` ON `AdminUPNVJ`(`NIP`);
