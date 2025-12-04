// src/utils/dateUtils.js

/**
 * Mengubah tanggal dan waktu menjadi objek Date.
 * @param {string} tanggal - Format YYYY-MM-DD
 * @param {string} waktu - Format HH:MM
 * @returns {Date}
 */
export function parseDateTime(tanggal, waktu) {
  return new Date(`${tanggal}T${waktu}`);
}

/**
 * Format objek Date menjadi string jam (HH:MM)
 * @param {Date} dateObj 
 * @param {string} locale 
 * @returns {string}
 */
export function formatTime(dateObj, locale = 'id-ID') {
  return dateObj.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
}

/**
 * Format objek Date menjadi string tanggal (d MMMM yyyy)
 * Contoh: 5 Mei 2025
 * @param {Date} dateObj 
 * @param {string} locale 
 * @returns {string}
 */
export function formatDate(dateObj, locale = 'id-ID') {
  return dateObj.toLocaleDateString(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
}

// utils/dateUtils.js (atau di tempat createPeminjaman)
export function toDateOnlyUTC(dateStr /* "YYYY-MM-DD" */) {
  const [y,m,d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m-1, d));
}