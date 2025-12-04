// src/utils/jsonUtils.js

/**
 * Custom replacer untuk JSON.stringify
 * Menangani BigInt dan Date supaya tidak error.
 * 
 * @param {string} key 
 * @param {*} value 
 * @returns {*} value
 */
export function customReplacer(key, value) {
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return value.toISOString();
  return value;
}
