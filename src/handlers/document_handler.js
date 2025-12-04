// src/handlers/document_handler.js

import { onPinjamDocument } from "../controllers/peminjaman/pinjamFlow.js";

/**
 * Handler untuk upload dokumen (contoh: KAK)
 */
export function registerDocumentHandler(bot) {
  
  bot.on("document", async (ctx) => {
    try {
      const handled = await onPinjamDocument(ctx);
      if (!handled) {
        await ctx.reply("📄 Dokumen tidak dikenali sebagai bagian dari proses peminjaman.");
      }
    } catch (error) {
      console.error("Error pada document handler:", error);
      await ctx.reply("🚫 Terjadi kesalahan saat memproses dokumen.");
    }
  });

}