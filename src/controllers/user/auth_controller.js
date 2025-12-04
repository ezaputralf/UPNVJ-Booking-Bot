// src/controllers/user/auth_controller.js

import axios from "axios";
import dotenv from "dotenv";
import { userState } from "../../state.js";
import { isOTPExpired, increaseAttempt, resetUserState } from "../../handlers/otp_handler.js";

dotenv.config();

const API_BASE_URL = process.env.API_BASE_URL;
const axiosInstance = axios.create({ baseURL: API_BASE_URL });

/**
 * Fungsi utility untuk mendapatkan pesan error dari Axios
 */
function getErrorMessage(error) {
  if (error.response?.data?.message) return error.response.data.message;
  if (typeof error.message === "string") return error.message;
  return "Terjadi kesalahan yang tidak diketahui.";
}

/**
 * Verifikasi Mahasiswa dengan NIM + OTP
 * - Jika input 10 digit => diproses sebagai NIM
 * - Jika input 6 digit => diproses sebagai OTP
 */
export async function verifyMahasiswa(ctx, input) {
  console.log("Verifikasi Mahasiswa, input:", input);
  try {
    const isOTP = /^\d{6}$/.test(input);
    const isNIM = /^\d{10}$/.test(input);
    const state = userState.get(ctx.from.id);

    if (isOTP) {
      if (state?.type === "waitingForOTP_Mahasiswa") {
        const { nim, expiresAt, attempts = 0 } = state;

        if (isOTPExpired(expiresAt)) {
          resetUserState(ctx.from.id);
          await ctx.reply("⚠️ Kode OTP Anda telah kedaluwarsa.\n\nSilakan masukkan NIM kembali untuk mendapatkan OTP baru.");
          return false;
        }

        if (attempts >= 3) {
          resetUserState(ctx.from.id);
          await ctx.reply("❌ Batas percobaan OTP (3x) telah terlampaui.\nSilakan mulai ulang dengan memasukkan NIM Anda kembali.");
          return false;
        }

        const response = await axiosInstance.post("/users/verify", {
          nim,
          otp: input,
          telegram_id: ctx.from.id
        });

        const { success, user, message } = response.data;

        if (success && user) {
          await ctx.reply(`✅ Verifikasi OTP berhasil! Selamat datang, *${user.nama}*`, { parse_mode: "Markdown" });
          resetUserState(ctx.from.id);
          return true;
        } else {
          increaseAttempt(ctx.from.id);
          const updatedState = userState.get(ctx.from.id);
          console.log("Jumlah attempt sekarang:", updatedState?.attempts);
          await ctx.reply(`❌ ${message || "OTP tidak valid."}`);
          return false;
        }
      } else {
        await ctx.reply("⚠️ Silakan masukkan NIM terlebih dahulu untuk mendapatkan OTP.");
        return false;
      }
    }

    if (isNIM) {
      const response = await axiosInstance.post("/users/verify", {
        nim: input,
        telegram_id: ctx.from.id
      });

      const { success, user, message } = response.data;

      if (message?.includes("OTP") || message?.includes("dikirim")) {
        const expiresAt = Date.now() + 5 * 60 * 1000;
        userState.set(ctx.from.id, {
          type: "waitingForOTP_Mahasiswa",
          nim: input,
          attempts: 0,
          expiresAt
        });
        console.log("State awal diset:", userState.get(ctx.from.id));

        const emailTujuan = `${input}@mahasiswa.upnvj.ac.id`;
        await ctx.reply(
          `📧 Kode OTP telah dikirim ke email kampus Anda: ${emailTujuan}\n\n` +
          `Silakan periksa inbox atau spam, lalu masukkan OTP di sini.\n\nKode OTP berlaku selama 5 menit.`
        );
        return "pending";
      }

      if (success && user) {
        await ctx.reply(`✅ Verifikasi berhasil! Selamat datang, *${user.nama}*`, { parse_mode: "Markdown" });
        return true;
      }

      await ctx.reply(
        message.includes("tidak ditemukan")
          ? `❌ *NIM tidak ditemukan di sistem.*\n\nPastikan Anda sudah terdaftar.\nKetik /bantuan untuk informasi lebih lanjut.` 
          : `❌ ${message}`,
        { parse_mode: "Markdown" }
      );      
      return false;
    }

    await ctx.reply("⚠️ Format tidak dikenali. Masukkan NIM (10 digit) atau OTP (6 digit).");
    return false;

  } catch (error) {
    console.error("Error verifyMahasiswa:", getErrorMessage(error));
    await ctx.reply(`❌ ${getErrorMessage(error)}`);
    return false;
  }
}