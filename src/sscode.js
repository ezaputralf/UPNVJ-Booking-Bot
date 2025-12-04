const prodiMap = {
    "101": "D3 Perbankan dan Keuangan",
    "102": "D3 Akuntansi",
    "111": "S1 Manajemen",
    "112": "S1 Akuntansi",
    "113": "S1 Ekonomi Pembangunan",
    "114": "S1 Ekonomi Syariah",
    "211": "S1 Kedokteran",
    "212": "S1 Farmasi",
    "311": "S1 Teknik Mesin",
    "312": "S1 Teknik Industri",
    "313": "S1 Teknik Perkapalan",
    "314": "S1 Teknik Elektro",
    "411": "S1 Ilmu Komunikasi",
    "412": "S1 Hubungan Internasional",
    "413": "S1 Ilmu Politik",
    "414": "S1 Sains Informasi",
    "501": "D3 Sistem Informasi",
    "511": "S1 Informatika",
    "512": "S1 Sistem Informasi",
    "611": "S1 Hukum",
    "701": "D3 Keperawatan",
    "702": "D3 Fisioterapi",
    "711": "S1 Ilmu Keperawatan",
    "713": "S1 Kesehatan Masyarakat",
    "714": "S1 Ilmu Gizi"
  };

const NIM_LENGTH = 10;
const KODE_PRODI_START = 4;
const KODE_PRODI_END = 7;
const MIN_ANGKATAN = 21;
const MAX_ANGKATAN = 24;

/**
 * Validasi format NIM
 */
function validateNIM(nim) {
  if (nim.length !== NIM_LENGTH) return `NIM harus terdiri dari ${NIM_LENGTH} digit.`;
  if (!/^\d+$/.test(nim)) return "NIM harus terdiri dari angka saja.";

  const angkatan = parseInt(nim.substring(0, 2), 10);
  if (angkatan < MIN_ANGKATAN || angkatan > MAX_ANGKATAN) {
    return `Angkatan hanya dapat memilih antara ${MIN_ANGKATAN} hingga ${MAX_ANGKATAN}.`;
  }
  
  // Validasi kode prodi
  const kodeProdi = nim.substring(KODE_PRODI_START, KODE_PRODI_END);
  if (!prodiMap[kodeProdi]) {
    return `Kode prodi '${kodeProdi}' tidak terdaftar.`;
  }

  return null;  // Valid
}
