import prisma from "../config/db.js";
import { userState } from "../state.js";
import { validateNIMMahasiswa } from "../rules/validation_rules.js";

export function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export async function storeMahasiswaOTP(userId, otp) {
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
  await prisma.User.update({
    where: { user_id: userId },
    data: {
      otp,
      otp_expires_at: expiresAt,
      verifikasi: false
    }
  });
}

export async function verifyMahasiswaOTP(user, otp) {
  if (!user.otp || !user.otp_expires_at) return "OTP belum dikirim. Silakan verifikasi ulang.";
  if (new Date() > user.otp_expires_at) {
    await prisma.User.update({
      where: { user_id: user.user_id },
      data: { otp: null, otp_expires_at: null }
    });
    return "OTP telah kedaluwarsa. Silakan verifikasi ulang.";
  }
  if (otp !== user.otp) return "OTP tidak valid.";
  await prisma.User.update({
    where: { user_id: user.user_id },
    data: { verifikasi: true, otp: null, otp_expires_at: null }
  });
  return null;
}

export function isOTPExpired(expiresAt) {
  return Date.now() > expiresAt;
}

export function increaseAttempt(telegramId) {
  const state = userState.get(telegramId);
  if (!state) return;
  const currentAttempts = state.attempts || 0;
  userState.set(telegramId, {
    ...state,
    attempts: currentAttempts + 1,
  });
}

export function resetUserState(telegramId) {
  userState.delete(telegramId);
}