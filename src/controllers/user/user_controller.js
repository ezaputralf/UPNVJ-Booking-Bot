import prisma from '../../config/db.js';
import { validateNIMMahasiswa } from "../../rules/validation_rules.js";
import { generateOTP, storeMahasiswaOTP, verifyMahasiswaOTP } from '../../handlers/otp_handler.js';
import { customReplacer } from '../../utils/jsonUtils.js';

/* ========================================================================
   FUNGSI CRUD USER
======================================================================== */

const allowedJenis = ["MAHASISWA", "STAF", "EKSTERNAL"];

/**
 * Menambahkan user baru ke database.
 */
export async function createUser(req, res) {
  try {
    const { nama, email, no_hp, jenis_peminjam, identitas, telegram_id } = req.body;

    if (!allowedJenis.includes(jenis_peminjam?.toUpperCase())) {
      return res.status(400).json({ error: "Jenis peminjam tidak valid." });
    }

    const newUser = await prisma.user.create({
      data: {
        nama,
        email,
        no_hp,
        jenis_peminjam: jenis_peminjam.toUpperCase(),
        identitas,
        telegram_id
      }
    });

    return res.status(201).json(newUser);

  } catch (error) {
    console.error('Error createUser:', error);
    return res.status(500).json({ error: 'Gagal menambahkan user.' });
  }
}

/**
 * Mengambil semua data user.
 */
export async function getAllUsers(req, res) {
  try {
    const users = await prisma.user.findMany();
    const safeUsers = JSON.parse(JSON.stringify(users, customReplacer));
    return res.json(safeUsers);

  } catch (error) {
    console.error('Error getAllUsers:', error);
    return res.status(500).json({ error: 'Gagal mengambil data user.' });
  }
}

/**
 * Mengambil user berdasarkan ID.
 */
export async function getUserById(req, res) {
  try {
    const { id } = req.params;

    const user = await prisma.user.findUnique({
      where: { user_id: Number(id) }
    });

    if (!user) return res.status(404).json({ error: 'User tidak ditemukan.' });

    return res.json(user);

  } catch (error) {
    console.error('Error getUserById:', error);
    return res.status(500).json({ error: 'Gagal mengambil data user.' });
  }
}

/**
 * Mengupdate data user.
 */
export async function updateUser(req, res) {
  try {
    const { id } = req.params;
    const { nama, email, no_hp, jenis_peminjam, identitas, telegram_id } = req.body;

    const existingUser = await prisma.user.findUnique({
      where: { user_id: Number(id) }
    });

    if (!existingUser) {
      return res.status(404).json({ error: 'User tidak ditemukan.' });
    }

    if (email || identitas) {
      const userWithSameData = await prisma.user.findFirst({
        where: {
          AND: [
            { NOT: { user_id: Number(id) } },
            { OR: [{ email: email ?? undefined }, { identitas: identitas ?? undefined }] }
          ]
        }
      });

      if (userWithSameData) {
        return res.status(400).json({ error: 'Email atau identitas sudah digunakan oleh user lain.' });
      }
    }

    let jenisPeminjamFinal = existingUser.jenis_peminjam;
    if (jenis_peminjam) {
      if (!allowedJenis.includes(jenis_peminjam.toUpperCase())) {
        return res.status(400).json({ error: "Jenis peminjam tidak valid." });
      }
      jenisPeminjamFinal = jenis_peminjam.toUpperCase();
    }

    const updatedUser = await prisma.user.update({
      where: { user_id: Number(id) },
      data: {
        nama: nama ?? existingUser.nama,
        email: email ?? existingUser.email,
        no_hp: no_hp ?? existingUser.no_hp,
        jenis_peminjam: jenisPeminjamFinal,
        identitas: identitas ?? existingUser.identitas,
        telegram_id: telegram_id ?? existingUser.telegram_id
      }
    });

    return res.json(updatedUser);

  } catch (error) {
    console.error('Error updateUser:', error);
    return res.status(500).json({ error: 'Gagal mengupdate user.' });
  }
}

/**
 * Menghapus user berdasarkan ID.
 */
export async function deleteUser(req, res) {
  try {
    const { id } = req.params;

    const existingUser = await prisma.user.findUnique({
      where: { user_id: Number(id) }
    });

    if (!existingUser) {
      return res.status(404).json({ error: 'User tidak ditemukan.' });
    }

    await prisma.user.delete({
      where: { user_id: Number(id) }
    });

    return res.json({ message: 'User berhasil dihapus.' });

  } catch (error) {
    console.error('Error deleteUser:', error);
    return res.status(500).json({ error: 'Gagal menghapus user.' });
  }
}

/* ========================================================================
   FUNGSI VERIFIKASI USER (MAHASISWA - NIM + OTP)
======================================================================== */

/**
 * Verifikasi Mahasiswa berdasarkan NIM + OTP.
 */
export async function verifyUser(req, res) {
  try {
    const { nim, otp, telegram_id } = req.body;

    if (!nim) {
      return res.status(400).json({
        success: false,
        message: "Mohon sertakan NIM untuk verifikasi."
      });
    }

    const { valid, errors } = validateNIMMahasiswa(nim);
    if (!valid) {
      return res.status(400).json({
        success: false,
        message: "NIM tidak valid: " + errors.join("; ")
      });
    }

    const emailExpected = `${nim}@mahasiswa.upnvj.ac.id`;
    const user = await prisma.user.findUnique({ where: { identitas: nim } });

    if (!user) {
      return res.status(404).json({
        success: false,
        message:
          "❌ NIM tidak ditemukan di sistem.\n\n" +
          "Silakan menghubungi Petugas Biro Umum dan Keuangan (Pak Syamsuri) " +
          "untuk memastikan NIM Anda telah terdaftar di sistem peminjaman.\n\n" +
          "Jika Anda merasa salah input NIM, silakan ulangi dengan perintah /start."
      });
    }    

    if (user.jenis_peminjam !== "MAHASISWA") {
      return res.status(400).json({
        success: false,
        message: "Data yang ditemukan bukan Mahasiswa."
      });
    }

    if (user.email !== emailExpected) {
      return res.status(400).json({
        success: false,
        message: "Email di database tidak sesuai dengan format resmi mahasiswa."
      });
    }

    // Jika belum memasukkan OTP
    if (!otp) {

      if (user.verifikasi && user.telegram_id !== telegram_id) {
        return res.status(403).json({
          success: false,
          message: "NIM ini sudah diverifikasi oleh akun Telegram lain."
        });
      }
    
      const generatedOTP = generateOTP();
      await storeMahasiswaOTP(user.user_id, generatedOTP);

      console.log(`Generated OTP untuk ${emailExpected}: ${generatedOTP}`);

      return res.json({
        success: "pending",
        message: "OTP telah dikirim ke email kampus Anda. Silakan masukkan OTP untuk verifikasi."
      });
    }

    // Jika sudah memasukkan OTP
    const otpError = await verifyMahasiswaOTP(user, otp);
    if (otpError) {
      return res.status(400).json({ success: false, message: otpError });
    }

    // Update verifikasi dan telegram_id
    if (user.telegram_id === null || user.telegram_id === telegram_id) {
      const updatedUser = await prisma.user.update({
        where: { user_id: user.user_id },
        data: {
          telegram_id,
          verifikasi: true,
          otp: null,
          otp_expires_at: null
        }
      });

      return res.json({
        success: true,
        user: {
          user_id: updatedUser.user_id,
          nama: updatedUser.nama,
          jenis_peminjam: updatedUser.jenis_peminjam
        }
      });
    } else {
      return res.status(400).json({
        success: false,
        message: "Akun ini sudah terverifikasi dengan akun Telegram lain.\n\nSilakan ketik /bantuan untuk panduan pemulihan."
      });
    }

  } catch (error) {
    console.error("Error verifyUser:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Terjadi kesalahan saat verifikasi user."
    });
  }
}

/**
 * Export generateOTP untuk keperluan testing manual (opsional).
 */
export { generateOTP };