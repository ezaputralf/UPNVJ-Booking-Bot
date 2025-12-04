// alat_parser.js
export function parseAlatTambahan(teks, daftarAlat) {
  const hasil = [];
  const entries = teks.toLowerCase().split(",").map(e => e.trim()).filter(e => e);

  for (const entri of entries) {
    const match = entri.match(/^(\d+)\s+(.+)/);
    if (!match) continue;

    const jumlah = parseInt(match[1], 10);
    const nama = match[2].toLowerCase();

    const alatCocok = daftarAlat.find(a => nama.includes(a.nama_alat.toLowerCase()));
    if (alatCocok) {
      hasil.push({ alat_id: alatCocok.id, jumlah });
    }
  }

  return hasil;
}
