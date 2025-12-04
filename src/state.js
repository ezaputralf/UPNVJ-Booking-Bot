// state.js
/**
 * Modul untuk menyimpan state pengguna secara sementara.
 * Menggunakan Map untuk menghindari konflik dengan properti bawaan objek dan 
 * memberikan performa pencarian yang lebih baik pada skala besar.
 *
 * Contoh penggunaan:
 *   // Menyimpan state
 *   userState.set(userId, { type: 'waitingForNIM' });
 *
 *   // Mengambil state
 *   const state = userState.get(userId);
 *
 *   // Menghapus state
 *   userState.delete(userId);
 */
export const userState = new Map();
