import prisma from "./config/db.js";

/**
 * Middleware untuk mengecek apakah user sudah terverifikasi.
 * Jika user ditemukan berdasarkan telegram_id, lanjutkan ke middleware berikutnya.
 * Jika tidak, kirim pesan verifikasi.
 *
 * @param {Object} ctx - Context dari Telegraf.
 * @param {Function} next - Fungsi untuk melanjutkan ke middleware selanjutnya.
 */
export async function isVerified(ctx, next) {
  try {
    const telegramId = ctx.from.id;
    const user = await prisma.user.findFirst({ where: { telegram_id: telegramId } });
    if (user) {
      return next();
    } else {
      return ctx.reply("Anda belum diverifikasi. Silakan jalankan /start untuk melakukan verifikasi.");
    }
  } catch (error) {
    console.error("Error checking verification:", error);
    return ctx.reply("Terjadi kesalahan saat memeriksa status verifikasi.");
  }
}
