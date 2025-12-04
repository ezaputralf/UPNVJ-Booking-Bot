// src/config/db.js

import { PrismaClient } from '@prisma/client';

// Inisialisasi Prisma Client untuk koneksi database
const prisma = new PrismaClient();

// Export instance prisma supaya bisa dipakai di seluruh project
export default prisma;