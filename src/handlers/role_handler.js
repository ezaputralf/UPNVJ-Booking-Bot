// src/handlers/role_handler.js

/**
 * Handler untuk memilih peran user (Mahasiswa, Staf, Eksternal)
 */
export function registerRoleHandlers(bot, userState) {
  
  const handleRoleSelection = (ctx, roleType, promptMessage) => {
    userState.set(ctx.from.id, { type: roleType });
    ctx.reply(promptMessage);
  };

  bot.hears("Mahasiswa", (ctx) =>
    handleRoleSelection(ctx, "waitingForNIM", "Silakan masukkan NIM Anda:")
  );

  bot.hears("Staf", (ctx) =>
    handleRoleSelection(ctx, "waitingForNIP", "Silakan masukkan NIP Anda:")
  );

  bot.hears("Eksternal", (ctx) =>
    handleRoleSelection(ctx, "waitingForEmail", "Silakan masukkan email Anda:")
  );
}