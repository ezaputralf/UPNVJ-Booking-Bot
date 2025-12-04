// __tests__/validation_rules.test.mjs
import { jest } from '@jest/globals';
import axios from 'axios';
import {
  validateTanggalBooking,
  validateWaktuPeminjaman,
  validateKAKFile,
  validateKAKDeadline,
  applyCancellationRules,
  validateNIMMahasiswa,
  validateJumlahAlatInput,
  parseNaturalDateInput,
  isPeminjamanExpired,
  validateStokAlat,
  detectConflictType
} from '../src/rules/validation_rules.js';

beforeAll(() => {
  jest.useFakeTimers().setSystemTime(new Date('2025-05-10T08:00:00Z'));
});
afterAll(() => {
  jest.useRealTimers();
});

describe("✅ Validasi Tanggal Booking", () => {
  test("format salah", () => {
    expect(validateTanggalBooking("10/05/2025")).toMatch(/Format/);
  });
  test("tanggal masa lalu", () => {
    expect(validateTanggalBooking("2025-05-01")).toMatch(/masa lalu/);
  });
  test("tanggal valid", () => {
    expect(validateTanggalBooking("2025-05-11")).toBe("");
  });
});

describe("✅ Validasi Waktu Peminjaman", () => {
  test("format jam salah", () => {
    expect(validateWaktuPeminjaman("9", "17:00")).toMatch(/format/i);
  });
  test("jam selesai < mulai", () => {
    expect(validateWaktuPeminjaman("10:00", "09:00")).toMatch(/lebih awal/i);
  });
  test("durasi < 30 menit", () => {
    expect(validateWaktuPeminjaman("10:00", "10:20")).toMatch(/minimal/i);
  });
  test("di luar jam operasional", () => {
    expect(validateWaktuPeminjaman("06:00", "08:00")).toMatch(/operasional/i);
  });
  test("waktu valid", () => {
    expect(validateWaktuPeminjaman("08:00", "09:00")).toBe("");
  });
});

describe("✅ Validasi File KAK", () => {
  test("format salah", () => {
    expect(validateKAKFile("image/png", 500000)).toMatch(/format/i);
  });
  test("terlalu besar", () => {
    expect(validateKAKFile("application/pdf", 2 * 1024 * 1024)).toMatch(/melebihi/);
  });
  test("valid", () => {
    expect(validateKAKFile("application/pdf", 500000)).toBeNull();
  });
});

describe("✅ Tenggat Upload KAK", () => {
  test("lewat 7 hari", () => {
    expect(validateKAKDeadline("2025-05-01")).toMatch(/7 hari/);
  });
  test("dalam batas", () => {
    expect(validateKAKDeadline("2025-05-09")).toBe("");
  });
});

describe("✅ Validasi Pembatalan", () => {
  test("tidak bisa jika tinggal 2 hari", () => {
    expect(applyCancellationRules("2025-05-11").canCancel).toBe(false);
  });
  test("bisa jika masih lama", () => {
    expect(applyCancellationRules("2025-05-15").canCancel).toBe(true);
  });
});

describe("✅ Validasi NIM Mahasiswa", () => {
  test("non-digit", () => {
    expect(validateNIMMahasiswa("abc123").valid).toBe(false);
  });
  test("kurang panjang", () => {
    expect(validateNIMMahasiswa("21105").valid).toBe(false);
  });
  test("valid", () => {
    expect(validateNIMMahasiswa("2110511087").valid).toBe(true);
  });
});

describe("✅ Jumlah Alat Input", () => {
  test("bukan angka", () => {
    expect(validateJumlahAlatInput("abc", 5).valid).toBe(false);
  });
  test("melebihi stok", () => {
    expect(validateJumlahAlatInput("10", 5).valid).toBe(false);
  });
  test("valid", () => {
    expect(validateJumlahAlatInput("3", 5).valid).toBe(true);
  });
});

describe("✅ Parsing Tanggal Natural", () => {
  test("format salah", () => {
    expect(parseNaturalDateInput("2025-05-01")).toHaveProperty("error");
  });
  test("bulan tidak valid", () => {
    expect(parseNaturalDateInput("5 Mango 2025, 08:00-09:00")).toHaveProperty("error");
  });
  test("valid", () => {
    expect(parseNaturalDateInput("5 Mei 2025, 08:00-10:00")).toHaveProperty("tanggal", "2025-05-05");
  });
});

describe("✅ Expired Peminjaman", () => {
  test("expired", () => {
    expect(isPeminjamanExpired("2025-05-09T08:00:00Z")).toBe(true);
  });
  test("belum expired", () => {
    expect(isPeminjamanExpired("2025-05-11T08:00:00Z")).toBe(false);
  });
});

describe("✅ Validasi Stok Alat (Mock)", () => {
  test("stok tidak cukup", async () => {
    jest.spyOn(axios, 'get').mockResolvedValueOnce({
      data: { data: [{ id: 1, nama_alat: "Proyektor", stok_tersedia: 2 }] }
    });
  
    const result = await validateStokAlat([{ alat_id: 1, jumlah: 5 }]);
    expect(typeof result).toBe("string");
    expect(result).toMatch(/tidak mencukupi/i);
  });  

  test("stok cukup", async () => {
    jest.spyOn(axios, 'get').mockResolvedValueOnce({
      data: { data: [{ id: 1, nama_alat: "Proyektor", stok_tersedia: 5 }] }
    });

    const result = await validateStokAlat([{ alat_id: 1, jumlah: 2 }]);
    expect(result).toBeNull();
  });
});

describe("✅ Konflik Jadwal (Mock detectConflictType)", () => {
  test("APPROVED_BLOCK jika bentrok jadwal approved", async () => {
    const mockPrisma = {
      peminjaman: {
        findFirst: jest.fn()
          .mockResolvedValueOnce({}) // return non-null untuk approved
      }
    };
    const result = await detectConflictType(1, "2025-05-11", "08:00", "10:00", mockPrisma);
    expect(result).toBe("APPROVED_BLOCK");
  });

  test("BENTROK jika jadwal pending/waiting", async () => {
    const mockPrisma = {
      peminjaman: {
        findFirst: jest
          .fn()
          .mockResolvedValueOnce(null) // approved: tidak ada
          .mockResolvedValueOnce({})   // pending: ada
      }
    };
    const result = await detectConflictType(1, "2025-05-11", "08:00", "10:00", mockPrisma);
    expect(result).toBe("BENTROK");
  });

  test("TIDAK_ADA jika tidak ada konflik", async () => {
    const mockPrisma = {
      peminjaman: {
        findFirst: jest.fn().mockResolvedValue(null) // semua null
      }
    };
    const result = await detectConflictType(1, "2025-05-11", "08:00", "10:00", mockPrisma);
    expect(result).toBe("TIDAK_ADA");
  });

  test("ERROR jika throw", async () => {
    const mockPrisma = {
      peminjaman: {
        findFirst: jest.fn().mockImplementation(() => { throw new Error("DB Error"); })
      }
    };
    const result = await detectConflictType(1, "2025-05-11", "08:00", "10:00", mockPrisma);
    expect(result).toBe("ERROR");
  });
});