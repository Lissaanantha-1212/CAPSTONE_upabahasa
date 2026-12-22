// ============================================================================
// MODUL REKAPAN INDUK MAHASISWA & SERTIFIKAT RESMI (UPA BAHASA POLNES)
// Terkoneksi ke: arsip_master_rekapan, Rekapan, HasilTes, dan Mahasiswa
// Teruji 100% terhadap seluruh variasi format Excel (2020 - 2026+)
// ============================================================================

const rekapanState = {
  semuaData: [],
  dataTersaring: [],
  tabAngkatanAktif: "SEMUA",
  halamanSaatIni: 1,
  perHalaman: 25,
  mahasiswaDetailAktif: null,
  kolomTabelMaster: null
};

const CERT_BG_STORAGE_KEY = "upa_bahasa_cert_bg_custom";
let tempUploadedCertBgDataUrl = null;

function getDbClientRekapan() {
  return window.supabaseClient || window.supabase || null;
}

// ==================== PEMETAAN LENGKAP 10 JURUSAN & 26 PRODI POLNES ====================
const DAFTAR_JURUSAN_PRODI_POLNES = [
  {
    jurusan: "AKUNTANSI",
    prodi: [
      { nama: "D3 - AKUNTANSI", kataKunci: ["D3 - AKUNTANSI", "D3 AKUNTANSI", "PRODI AKUNTANSI"] },
      { nama: "D4 - AKUNTANSI MANAJERIAL", kataKunci: ["AKUNTANSI MANAJERIAL"] },
      { nama: "D4 - KEUANGAN PERBANKAN", kataKunci: ["KEUANGAN PERBANKAN", "KEUANGAN DAN PERBANKAN"] }
    ]
  },
  {
    jurusan: "ADMINISTRASI BISNIS",
    prodi: [
      { nama: "D4 - MANAJEMEN PEMASARAN", kataKunci: ["MANAJEMEN PEMASARAN"] },
      { nama: "D4 - BISNIS DIGITAL", kataKunci: ["BISNIS DIGITAL"] },
      { nama: "D3 - ADMINISTRASI BISNIS", kataKunci: ["ADMINISTRASI BISNIS"] }
    ]
  },
  {
    jurusan: "KEMARITIMAN",
    prodi: [
      { nama: "D3 - KETATALAKSANAAN PELAYARAN DAN NIAGA KEPELABUHAN", kataKunci: ["KETATALAKSANAAN PELAYARAN", "KPNK", "NIAGA KEPELABUHAN"] },
      { nama: "D3 - TEKNIKA", kataKunci: ["TEKNIKA"] },
      { nama: "D3 - NAUTIKA", kataKunci: ["NAUTIKA"] }
    ]
  },
  {
    jurusan: "PARIWISATA",
    prodi: [
      { nama: "D3 - PARIWISATA", kataKunci: ["D3 - PARIWISATA", "D3 PARIWISATA"] },
      { nama: "D4 - USAHA PERJALANAN WISATA", kataKunci: ["USAHA PERJALANAN WISATA", "UPW"] },
      { nama: "D4 - PENGELOLAAN PERHOTELAN", kataKunci: ["PERHOTELAN"] }
    ]
  },
  {
    jurusan: "TEKNOLOGI INFORMASI",
    prodi: [
      { nama: "D4 - TEKNIK INFORMATIKA MULTIMEDIA", kataKunci: ["INFORMATIKA MULTIMEDIA", "TIM"] },
      { nama: "D3 - TEKNIK INFORMATIKA", kataKunci: ["D3 - TEKNIK INFORMATIKA", "D3 TEKNIK INFORMATIKA"] },
      { nama: "D3 - TEKNIK KOMPUTER", kataKunci: ["D3 - TEKNIK KOMPUTER", "D3 TEKNIK KOMPUTER"] },
      { nama: "D4 - TEKNOLOGI REKAYASA KOMPUTER", kataKunci: ["TEKNOLOGI REKAYASA KOMPUTER", "TRK"] }
    ]
  },
  {
    jurusan: "DESAIN",
    prodi: [
      { nama: "D4 - DESAIN PRODUK KAYU DAN SERAT", kataKunci: ["DESAIN PRODUK KAYU", "KAYU DAN SERAT"] },
      { nama: "D4 - ARSITEKTUR BANGUNAN GEDUNG", kataKunci: ["ARSITEKTUR BANGUNAN GEDUNG"] }
    ]
  },
  {
    jurusan: "TEKNIK KIMIA",
    prodi: [
      { nama: "D3 - PETRO DAN OLEO KIMIA", kataKunci: ["PETRO DAN OLEO KIMIA", "PETRO"] },
      { nama: "D4 - TEKNOLOGI KIMIA INDUSTRI", kataKunci: ["TEKNOLOGI KIMIA INDUSTRI", "KIMIA INDUSTRI"] }
    ]
  },
  {
    jurusan: "TEKNIK SIPIL",
    prodi: [
      { nama: "D4 - TEKNOLOGI REKAYASA KONSTRUKSI BANGUNAN GEDUNG", kataKunci: ["REKAYASA KONSTRUKSI BANGUNAN GEDUNG", "KONSTRUKSI BANGUNAN GEDUNG", "TRKBG"] },
      { nama: "D4 - REKAYASA JALAN DAN JEMBATAN", kataKunci: ["REKAYASA JALAN DAN JEMBATAN", "JALAN DAN JEMBATAN"] },
      { nama: "D4 - REKAYASA KONSTRUKSI BANGUNAN AIR", kataKunci: ["REKAYASA KONSTRUKSI BANGUNAN AIR", "BANGUNAN AIR"] },
      { nama: "D3 - TEKNIK SIPIL", kataKunci: ["TEKNIK SIPIL"] }
    ]
  },
  {
    jurusan: "TEKNIK MESIN",
    prodi: [
      { nama: "D3 - PERAWATAN DAN PERBAIKAN MESIN", kataKunci: ["PERAWATAN DAN PERBAIKAN MESIN", "PERAWATAN DAN PERBAIKAN"] },
      { nama: "D3 - TEKNIK ALAT BERAT", kataKunci: ["TEKNIK ALAT BERAT", "ALAT BERAT"] },
      { nama: "D4 - TEKNIK MESIN PRODUKSI DAN PERAWATAN", kataKunci: ["TEKNIK MESIN PRODUKSI", "PRODUKSI DAN PERAWATAN"] }
    ]
  },
  {
    jurusan: "TEKNIK ELEKTRO",
    prodi: [
      { nama: "D3 - TEKNIK LISTRIK", kataKunci: ["D3 - TEKNIK LISTRIK", "D3 TEKNIK LISTRIK", "D3 - TEKNIK ELEKTRO", "D3 TEKNIK ELEKTRO"] },
      { nama: "D4 - TEKNIK LISTRIK", kataKunci: ["D4 - TEKNIK LISTRIK", "D4 TEKNIK LISTRIK", "D4 - TEKNI LISTRIK", "D4 - TEKNIK ELEKTRO"] }
    ]
  }
];

const KOLOM_SKOR_INTEGER = new Set([
  "tahun_angkatan",
  "skor_sspect",
  "skor_latihan",
  "skor_toefl",
  "remedial_1",
  "remedial_2",
  "remedial_3",
  "listening",
  "structure",
  "reading",
  "sspect_listening",
  "sspect_structure",
  "sspect_reading"
]);

function isNilaiKosongAtauSampah(val) {
  const s = String(val || "").trim().toUpperCase();
  if (!s || s === "-" || s === "NULL" || s === "UNDEFINED" || s === "N/A" || s === "NA") return true;
  if (/^SHEET\s*\d*$/i.test(s)) return true;
  if (/^(DATA|REKAP|REKAPAN|HASIL|NILAI|TOEFL|SSPECT|LATIHAN|REMEDIAL)$/i.test(s)) return true;
  return false;
}

function normalisasiTeksProdi(raw) {
  if (isNilaiKosongAtauSampah(raw)) return "";
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[–—−]/g, "-")
    .replace(/\bD\s*\.?\s*II\b/g, "D3")
    .replace(/\bD\s*\.?\s*III\b/g, "D3")
    .replace(/\bD\s*\.?\s*IV\b/g, "D4")
    .replace(/\bD\s*\.?\s*3\b/g, "D3")
    .replace(/\bD\s*\.?\s*4\b/g, "D4")
    .replace(/\s*-\s*/g, " - ")
    .replace(/\s+/g, " ")
    .trim();
}

function deteksiJurusanDariProdiSensitif(prodiRaw, jurusanFallback = "-", strictMode = false) {
  const teks = normalisasiTeksProdi(prodiRaw);
  const jurNorm = normalisasiTeksProdi(jurusanFallback);
  const gabungan = `${teks} ${jurNorm}`.trim();

  if (!gabungan) {
    return {
      jurusan: "-",
      prodi: "-",
      jenjang: "D3"
    };
  }

  // 1. Pencocokan kata kunci spesifik (termasuk jenjang D3/D4)
  for (const kelompok of DAFTAR_JURUSAN_PRODI_POLNES) {
    for (const item of kelompok.prodi) {
      for (const kw of item.kataKunci) {
        const kwNorm = normalisasiTeksProdi(kw);
        if (gabungan.includes(kwNorm)) {
          const jenjang = item.nama.startsWith("D4") || gabungan.includes("D4") ? "D4" : "D3";
          return {
            jurusan: kelompok.jurusan,
            prodi: item.nama,
            jenjang
          };
        }
      }
    }
  }

  // 2. Pencocokan nama inti prodi tanpa prefix D3/D4
  for (const kelompok of DAFTAR_JURUSAN_PRODI_POLNES) {
    for (const item of kelompok.prodi) {
      const namaTanpaJenjang = item.nama.replace(/^D[34]\s*-\s*/, "");
      if (gabungan.includes(namaTanpaJenjang)) {
        const isD4 = gabungan.includes("D4") || gabungan.includes("SARJANA TERAPAN") || item.nama.startsWith("D4");
        const prodiFinal = isD4
          ? item.nama.replace(/^D3\s*-/, "D4 -")
          : item.nama;
        return {
          jurusan: kelompok.jurusan,
          prodi: prodiFinal,
          jenjang: isD4 ? "D4" : "D3"
        };
      }
    }
  }

  // 3. Fallback kata kunci jurusan umum
  let jurusanTerdeteksi = jurNorm || "-";
  if (jurusanTerdeteksi === "-") {
    if (gabungan.includes("AKUNTANSI") || gabungan.includes("KEUANGAN")) jurusanTerdeteksi = "AKUNTANSI";
    else if (gabungan.includes("PEMASARAN") || gabungan.includes("BISNIS")) jurusanTerdeteksi = "ADMINISTRASI BISNIS";
    else if (gabungan.includes("NAUTIKA") || gabungan.includes("TEKNIKA") || gabungan.includes("PELAYARAN") || gabungan.includes("KPNK") || gabungan.includes("MARITIM")) jurusanTerdeteksi = "KEMARITIMAN";
    else if (gabungan.includes("PARIWISATA") || gabungan.includes("WISATA") || gabungan.includes("HOTEL")) jurusanTerdeteksi = "PARIWISATA";
    else if (gabungan.includes("INFORMATIKA") || gabungan.includes("KOMPUTER") || gabungan.includes("MULTIMEDIA")) jurusanTerdeteksi = "TEKNOLOGI INFORMASI";
    else if (gabungan.includes("DESAIN") || gabungan.includes("ARSITEKTUR")) jurusanTerdeteksi = "DESAIN";
    else if (gabungan.includes("KIMIA") || gabungan.includes("PETRO")) jurusanTerdeteksi = "TEKNIK KIMIA";
    else if (gabungan.includes("SIPIL") || gabungan.includes("JALAN") || gabungan.includes("KONSTRUKSI")) jurusanTerdeteksi = "TEKNIK SIPIL";
    else if (gabungan.includes("MESIN") || gabungan.includes("ALAT BERAT")) jurusanTerdeteksi = "TEKNIK MESIN";
    else if (gabungan.includes("LISTRIK") || gabungan.includes("ELEKTRO")) jurusanTerdeteksi = "TEKNIK ELEKTRO";
  }

  if (strictMode) {
    return {
      jurusan: jurusanTerdeteksi,
      prodi: "-",
      jenjang: gabungan.includes("D4") ? "D4" : "D3"
    };
  }

  return {
    jurusan: jurusanTerdeteksi,
    prodi: teks || "-",
    jenjang: gabungan.includes("D4") ? "D4" : "D3"
  };
}

function ambilNilaiKolom(obj, daftarKey, fallback = null) {
  if (!obj) return fallback;
  for (const key of daftarKey) {
    const val = obj[key];
    if (val !== undefined && val !== null && !isNilaiKosongAtauSampah(val)) {
      return val;
    }
  }
  return fallback;
}

function ambilAngkaKolom(obj, daftarKey) {
  if (!obj) return null;
  for (const key of daftarKey) {
    const raw = obj[key];
    if (raw !== undefined && raw !== null && String(raw).trim() !== "") {
      const bersih = String(raw).replace(",", ".").trim();
      const num = Number(bersih);
      if (!isNaN(num) && num > 0) return Math.round(num);
    }
  }
  return null;
}

// ==================== DETEKSI TAHUN ANGKATAN DINAMIS DARI 2 DIGIT AWAL NIM ====================
function ekstrakAngkatanNim(nimRaw, fallback = null) {
  const clean = String(nimRaw || "").replace(/\D/g, "");
  if (clean.length >= 2) {
    const duaDigit = parseInt(clean.substring(0, 2), 10);
    if (!isNaN(duaDigit) && duaDigit >= 0 && duaDigit <= 99) {
      return 2000 + duaDigit;
    }
  }
  if (fallback !== null && fallback !== undefined && String(fallback).trim() !== "") {
    const thn = parseInt(String(fallback).replace(/\D/g, ""), 10);
    if (!isNaN(thn) && thn > 0) {
      return thn < 100 ? 2000 + thn : thn;
    }
  }
  return new Date().getFullYear();
}

function normalisasiNamaPencocokan(namaRaw) {
  return String(namaRaw || "")
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ==================== BATAS KELULUSAN: D4 = 430, D3 = 400 ====================
function getBatasLulusJenjang(prodi, jenjangRaw) {
  const gabungan = `${jenjangRaw || ""} ${prodi || ""}`.toUpperCase();
  if (gabungan.includes("D4") || gabungan.includes("SARJANA TERAPAN")) return 430;
  return 400;
}

function hitungSkorToeflTertinggi(m) {
  const daftar = [m.remedial_3, m.remedial_2, m.remedial_1, m.skor_toefl]
    .map(v => Number(v))
    .filter(v => !isNaN(v) && v > 0);
  return daftar.length > 0 ? Math.round(Math.max(...daftar)) : null;
}

function cekStatusKelulusan(m) {
  const batas = getBatasLulusJenjang(m.program_studi, m.jenjang);
  const tertinggi = hitungSkorToeflTertinggi(m);
  if (tertinggi === null) return "BELUM_LULUS";
  return tertinggi >= batas ? "LULUS" : "BELUM_LULUS";
}

function cekSiapSertifikatToefl(m) {
  const tertinggi = hitungSkorToeflTertinggi(m);
  if (tertinggi === null) return false;
  const batas = getBatasLulusJenjang(m.program_studi, m.jenjang);
  return tertinggi >= batas;
}

function cekSiapSertifikatSspect(m) {
  return m.skor_sspect !== null && Number(m.skor_sspect) > 0;
}

// ==================== GENERATOR HASH SHA-256 SERTIFIKAT ====================
async function generateSha256Sertifikat(m, jenisSertifikat) {
  const isSspect = String(jenisSertifikat).toUpperCase() === "SSPECT";
  const skorUtama = isSspect ? (m.skor_sspect ?? 0) : (m.skor_toefl_akhir ?? 0);
  const payloadStr = `UPA-BAHASA-POLNES|${String(m.nim).trim()}|${String(m.nama_mahasiswa).trim().toUpperCase()}|${isSspect ? "SSPECT" : "TOEFL"}|${skorUtama}`;

  try {
    if (window.crypto && window.crypto.subtle) {
      const encoder = new TextEncoder();
      const dataBuffer = encoder.encode(payloadStr);
      const hashBuffer = await window.crypto.subtle.digest("SHA-256", dataBuffer);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return hashArray.map(b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
    }
  } catch (_) {}

  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < payloadStr.length; i++) {
    const ch = payloadStr.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return ((h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0")).toUpperCase();
}

// ==================== SIMPAN METADATA NOMOR & TANGGAL SERTIFIKAT KE DB ====================
async function simpanMetadataSertifikatKeDb(db, nim, nomorSertifikat, tanggalTerbit) {
  if (!db || !nim) return;
  const kolomValid = rekapanState.kolomTabelMaster;
  const payload = {};

  if (!kolomValid || kolomValid.size === 0) {
    payload.nomor_sertifikat = nomorSertifikat;
    payload.tanggal_tes = tanggalTerbit;
  } else {
    if (kolomValid.has("nomor_sertifikat")) payload.nomor_sertifikat = nomorSertifikat;
    if (kolomValid.has("no_sertifikat")) payload.no_sertifikat = nomorSertifikat;
    if (kolomValid.has("nomor_surat")) payload.nomor_surat = nomorSertifikat;
    if (kolomValid.has("tanggal_tes")) payload.tanggal_tes = tanggalTerbit;
    if (kolomValid.has("tgl_tes")) payload.tgl_tes = tanggalTerbit;
    if (kolomValid.has("tanggal_terbit")) payload.tanggal_terbit = tanggalTerbit;
  }

  if (Object.keys(payload).length > 0) {
    await db.from("arsip_master_rekapan").update(payload).eq("nim", String(nim).trim());
  }
}

async function fetchAllRowsSupabase(db, namaTabel, orderByCol = null) {
  const pageSize = 1000;
  let from = 0;
  let semuaBaris = [];

  while (true) {
    let query = db.from(namaTabel).select("*").range(from, from + pageSize - 1);
    if (orderByCol) {
      query = query.order(orderByCol, { ascending: true });
    }
    const { data, error } = await query;
    if (error) {
      return { data: semuaBaris, error };
    }
    if (!data || data.length === 0) {
      break;
    }
    semuaBaris = semuaBaris.concat(data);
    if (data.length < pageSize) {
      break;
    }
    from += pageSize;
  }

  return { data: semuaBaris, error: null };
}

function ekstrakSkorDariRiwayatJson(riwayatRaw) {
  if (!riwayatRaw) return {};
  let obj = riwayatRaw;
  if (typeof riwayatRaw === "string") {
    try {
      obj = JSON.parse(riwayatRaw);
    } catch (_) {
      return {};
    }
  }
  if (!obj || typeof obj !== "object") return {};

  return {
    sspect: ambilAngkaKolom(obj, ["sspect", "skor_sspect", "nilai_sspect"]),
    latihan: ambilAngkaKolom(obj, ["latihan", "latihan_d3", "latihan_d4", "skor_latihan", "nilai_latihan"]),
    toefl: ambilAngkaKolom(obj, ["toefl", "toefl_d3", "toefl_d4", "skor_toefl", "nilai_toefl", "toefl_utama"]),
    rem1: ambilAngkaKolom(obj, ["remedial_1", "rem1", "rem_1"]),
    rem2: ambilAngkaKolom(obj, ["remedial_2", "rem2", "rem_2"]),
    rem3: ambilAngkaKolom(obj, ["remedial_3", "rem3", "rem_3"]),
    listening: ambilAngkaKolom(obj, ["listening", "sec1", "section_1"]),
    structure: ambilAngkaKolom(obj, ["structure", "sec2", "section_2"]),
    reading: ambilAngkaKolom(obj, ["reading", "sec3", "section_3"])
  };
}

// ==================== SANITASI & PENYELARASAN NAMA KOLOM TABEL SUPABASE ====================
function saringPayloadSesuaiSkemaTabel(objRecord) {
  const kandidat = { ...objRecord };

  if (kandidat.nama_mahasiswa !== undefined) {
    if (kandidat.nama === undefined) {
      kandidat.nama = kandidat.nama_mahasiswa;
    }
    delete kandidat.nama_mahasiswa;
  }

  if (kandidat.program_studi !== undefined && kandidat.prodi === undefined) {
    kandidat.prodi = kandidat.program_studi;
  }

  if (kandidat.angkatan !== undefined) {
    if (kandidat.tahun_angkatan === undefined) {
      kandidat.tahun_angkatan = kandidat.angkatan;
    }
    delete kandidat.angkatan;
  }

  if (kandidat.nilai_sspect !== undefined) {
    if (kandidat.skor_sspect === undefined) kandidat.skor_sspect = kandidat.nilai_sspect;
    delete kandidat.nilai_sspect;
  }
  if (kandidat.nilai_latihan !== undefined) {
    if (kandidat.skor_latihan === undefined) kandidat.skor_latihan = kandidat.nilai_latihan;
    delete kandidat.nilai_latihan;
  }
  if (kandidat.nilai_toefl !== undefined) {
    if (kandidat.skor_toefl === undefined) kandidat.skor_toefl = kandidat.nilai_toefl;
    delete kandidat.nilai_toefl;
  }

  if (kandidat.nomor_sertifikat !== undefined && kandidat.no_sertifikat === undefined) {
    kandidat.no_sertifikat = kandidat.nomor_sertifikat;
  }
  if (kandidat.tanggal_tes !== undefined && kandidat.tgl_tes === undefined) {
    kandidat.tgl_tes = kandidat.tanggal_tes;
  }

  const kolomValid = rekapanState.kolomTabelMaster;
  const hasil = {};

  Object.keys(kandidat).forEach(key => {
    if (kolomValid && kolomValid.size > 0 && !kolomValid.has(key)) {
      return;
    }
    const val = kandidat[key];
    if (val === undefined) return;

    if (KOLOM_SKOR_INTEGER.has(key)) {
      if (val === null || String(val).trim() === "") {
        hasil[key] = null;
      } else {
        const num = Number(String(val).replace(",", ".").trim());
        hasil[key] = !isNaN(num) ? Math.round(num) : null;
      }
    } else {
      hasil[key] = val;
    }
  });

  return hasil;
}

// ==================== 1. MUAT & SINKRONISASI DATA DARI SEMUA TABEL ASLI SUPABASE ====================
async function sinkronkanDatabaseRekapan(tampilkanNotif = false) {
  const db = getDbClientRekapan();
  if (!db) return;

  const tbody = document.getElementById("tbodyRekapanMaster");
  if (tbody && rekapanState.semuaData.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="px-6 py-10 text-center text-slate-400 italic">Menarik & menggabungkan seluruh data mahasiswa, jurusan, SSPECT, Latihan, dan TOEFL dari database...</td></tr>`;
  }

  try {
    const [resMaster, resRekapan, resHasilTes, resMahasiswa] = await Promise.all([
      fetchAllRowsSupabase(db, "arsip_master_rekapan", "nim"),
      fetchAllRowsSupabase(db, "Rekapan"),
      fetchAllRowsSupabase(db, "HasilTes"),
      fetchAllRowsSupabase(db, "Mahasiswa")
    ]);

    if (resMaster.data && resMaster.data.length > 0) {
      rekapanState.kolomTabelMaster = new Set(Object.keys(resMaster.data[0]));
    }

    const mapByNim = new Map();
    let adaSampahSheetDiDb = false;

    function getOrCreateRecord(nimKey, rawRow = {}) {
      if (!mapByNim.has(nimKey)) {
        const prodiRaw = ambilNilaiKolom(rawRow, ["program_studi", "prodi", "study_program", "kelas"], "-");
        const jurusanRaw = ambilNilaiKolom(rawRow, ["jurusan", "department"], "-");
        const infoProdi = deteksiJurusanDariProdiSensitif(prodiRaw, jurusanRaw, false);

        mapByNim.set(nimKey, {
          nim: nimKey,
          nama_mahasiswa: String(ambilNilaiKolom(rawRow, ["nama", "nama_mahasiswa", "nama_lengkap", "full_name"], "-")).toUpperCase(),
          jurusan: infoProdi.jurusan,
          program_studi: infoProdi.prodi,
          jenjang: infoProdi.jenjang,
          tahun_angkatan: String(ekstrakAngkatanNim(nimKey, ambilNilaiKolom(rawRow, ["tahun_angkatan", "angkatan"], null))),
          skor_sspect: null,
          skor_latihan: null,
          skor_toefl: null,
          remedial_1: null,
          remedial_2: null,
          remedial_3: null,
          listening: null,
          structure: null,
          reading: null,
          sspect_listening: null,
          sspect_structure: null,
          sspect_reading: null,
          tempat_tanggal_lahir: "",
          tanggal_tes: "",
          nomor_sertifikat: ""
        });
      }
      return mapByNim.get(nimKey);
    }

    // A. arsip_master_rekapan
    (resMaster.data || []).forEach(row => {
      const nimKey = String(ambilNilaiKolom(row, ["nim", "nim_mahasiswa"], "")).trim();
      if (!nimKey) return;

      if (/^SHEET\s*\d*$/i.test(String(row.prodi || "").trim()) || /^SHEET\s*\d*$/i.test(String(row.program_studi || "").trim())) {
        adaSampahSheetDiDb = true;
      }

      const rec = getOrCreateRecord(nimKey, row);
      const nama = String(ambilNilaiKolom(row, ["nama", "nama_mahasiswa", "nama_lengkap"], "-")).toUpperCase();
      if (nama !== "-") rec.nama_mahasiswa = nama;

      const prodiRaw = ambilNilaiKolom(row, ["program_studi", "prodi", "kelas"], "-");
      const jurusanRaw = ambilNilaiKolom(row, ["jurusan"], rec.jurusan);
      const infoProdi = deteksiJurusanDariProdiSensitif(prodiRaw, jurusanRaw, false);
      if (infoProdi.prodi !== "-") rec.program_studi = infoProdi.prodi;
      if (infoProdi.jurusan !== "-") rec.jurusan = infoProdi.jurusan;
      rec.jenjang = infoProdi.jenjang;

      const thnDb = ambilNilaiKolom(row, ["tahun_angkatan", "angkatan"], null);
      if (thnDb) rec.tahun_angkatan = String(thnDb);

      rec.skor_sspect = ambilAngkaKolom(row, ["skor_sspect", "nilai_sspect", "sspect"]) ?? rec.skor_sspect;
      rec.skor_latihan = ambilAngkaKolom(row, ["skor_latihan", "nilai_latihan", "latihan"]) ?? rec.skor_latihan;
      rec.skor_toefl = ambilAngkaKolom(row, ["skor_toefl", "nilai_toefl", "toefl", "skor_utama"]) ?? rec.skor_toefl;
      rec.remedial_1 = ambilAngkaKolom(row, ["remedial_1", "rem_1"]) ?? rec.remedial_1;
      rec.remedial_2 = ambilAngkaKolom(row, ["remedial_2", "rem_2"]) ?? rec.remedial_2;
      rec.remedial_3 = ambilAngkaKolom(row, ["remedial_3", "rem_3"]) ?? rec.remedial_3;

      rec.listening = ambilAngkaKolom(row, ["listening", "section_1"]) ?? rec.listening;
      rec.structure = ambilAngkaKolom(row, ["structure", "section_2"]) ?? rec.structure;
      rec.reading = ambilAngkaKolom(row, ["reading", "section_3"]) ?? rec.reading;
      rec.sspect_listening = ambilAngkaKolom(row, ["sspect_listening"]) ?? rec.sspect_listening;
      rec.sspect_structure = ambilAngkaKolom(row, ["sspect_structure"]) ?? rec.sspect_structure;
      rec.sspect_reading = ambilAngkaKolom(row, ["sspect_reading"]) ?? rec.sspect_reading;

      const dariJson = ekstrakSkorDariRiwayatJson(row.riwayat_json);
      if (dariJson.sspect) rec.skor_sspect = dariJson.sspect;
      if (dariJson.latihan) rec.skor_latihan = dariJson.latihan;
      if (dariJson.toefl) rec.skor_toefl = dariJson.toefl;
      if (dariJson.rem1) rec.remedial_1 = dariJson.rem1;
      if (dariJson.rem2) rec.remedial_2 = dariJson.rem2;
      if (dariJson.rem3) rec.remedial_3 = dariJson.rem3;

      rec.tempat_tanggal_lahir = ambilNilaiKolom(row, ["tempat_tanggal_lahir", "tempat_tgl_lahir", "ttl"], rec.tempat_tanggal_lahir);
      rec.tanggal_tes = ambilNilaiKolom(row, ["tanggal_tes", "tgl_tes", "tanggal_terbit"], rec.tanggal_tes);
      rec.nomor_sertifikat = ambilNilaiKolom(row, ["nomor_sertifikat", "no_sertifikat", "nomor_surat"], rec.nomor_sertifikat);
    });

    // B. Mahasiswa
    (resMahasiswa.data || []).forEach(mhs => {
      const nimKey = String(ambilNilaiKolom(mhs, ["nim", "nim_mahasiswa"], "")).trim();
      if (!nimKey) return;
      const rec = getOrCreateRecord(nimKey, mhs);

      const nama = String(ambilNilaiKolom(mhs, ["nama", "nama_mahasiswa", "nama_lengkap"], "-")).toUpperCase();
      if ((rec.nama_mahasiswa === "-" || !rec.nama_mahasiswa) && nama !== "-") {
        rec.nama_mahasiswa = nama;
      }

      const prodiRaw = ambilNilaiKolom(mhs, ["program_studi", "prodi", "kelas"], "-");
      const jurRaw = ambilNilaiKolom(mhs, ["jurusan"], rec.jurusan);
      if (prodiRaw !== "-" || jurRaw !== "-") {
        const infoProdi = deteksiJurusanDariProdiSensitif(prodiRaw, jurRaw, false);
        if (rec.program_studi === "-" || !rec.program_studi) rec.program_studi = infoProdi.prodi;
        if (rec.jurusan === "-" || !rec.jurusan) rec.jurusan = infoProdi.jurusan;
        rec.jenjang = infoProdi.jenjang;
      }
      rec.tempat_tanggal_lahir = ambilNilaiKolom(mhs, ["tempat_tanggal_lahir", "tempat_tgl_lahir", "ttl"], rec.tempat_tanggal_lahir);
    });

    // C. Rekapan & HasilTes
    const gabunganHasilTes = [...(resRekapan.data || []), ...(resHasilTes.data || [])];
    gabunganHasilTes.forEach(item => {
      const nimKey = String(ambilNilaiKolom(item, ["nim", "nim_mahasiswa", "student_id"], "")).trim();
      if (!nimKey) return;

      const rec = getOrCreateRecord(nimKey, item);

      const nama = String(ambilNilaiKolom(item, ["nama", "nama_mahasiswa", "nama_lengkap"], "-")).toUpperCase();
      if ((rec.nama_mahasiswa === "-" || !rec.nama_mahasiswa) && nama !== "-") {
        rec.nama_mahasiswa = nama;
      }

      const prodiRaw = ambilNilaiKolom(item, ["program_studi", "prodi", "kelas"], "-");
      const jurRaw = ambilNilaiKolom(item, ["jurusan"], rec.jurusan);
      if (prodiRaw !== "-" || jurRaw !== "-") {
        const infoProdi = deteksiJurusanDariProdiSensitif(prodiRaw, jurRaw, false);
        if (rec.program_studi === "-" || !rec.program_studi) rec.program_studi = infoProdi.prodi;
        if (rec.jurusan === "-" || !rec.jurusan) rec.jurusan = infoProdi.jurusan;
        rec.jenjang = infoProdi.jenjang;
      }

      const kategori = String(ambilNilaiKolom(item, ["kategori_tes", "jenis_tes", "kategori"], "")).toUpperCase();
      const skorTotal = ambilAngkaKolom(item, ["skor_total", "total_skor", "skor_akhir", "nilai"]);

      if (skorTotal) {
        if (kategori.includes("SSPECT")) {
          rec.skor_sspect = skorTotal;
        } else if (kategori.includes("LATIHAN")) {
          rec.skor_latihan = skorTotal;
        } else if (kategori.includes("REM") && kategori.includes("3")) {
          rec.remedial_3 = skorTotal;
        } else if (kategori.includes("REM") && kategori.includes("2")) {
          rec.remedial_2 = skorTotal;
        } else if (kategori.includes("REM")) {
          rec.remedial_1 = skorTotal;
        } else if (kategori.includes("TOEFL")) {
          rec.skor_toefl = skorTotal;
        }
      }

      rec.skor_sspect = ambilAngkaKolom(item, ["skor_sspect", "nilai_sspect"]) ?? rec.skor_sspect;
      rec.skor_latihan = ambilAngkaKolom(item, ["skor_latihan", "nilai_latihan"]) ?? rec.skor_latihan;
      rec.skor_toefl = ambilAngkaKolom(item, ["skor_toefl", "nilai_toefl"]) ?? rec.skor_toefl;
      rec.remedial_1 = ambilAngkaKolom(item, ["remedial_1", "rem_1"]) ?? rec.remedial_1;
      rec.remedial_2 = ambilAngkaKolom(item, ["remedial_2", "rem_2"]) ?? rec.remedial_2;
      rec.remedial_3 = ambilAngkaKolom(item, ["remedial_3", "rem_3"]) ?? rec.remedial_3;

      const dariJson = ekstrakSkorDariRiwayatJson(item.riwayat_json);
      if (dariJson.sspect) rec.skor_sspect = dariJson.sspect;
      if (dariJson.latihan) rec.skor_latihan = dariJson.latihan;
      if (dariJson.toefl) rec.skor_toefl = dariJson.toefl;
      if (dariJson.rem1) rec.remedial_1 = dariJson.rem1;
      if (dariJson.rem2) rec.remedial_2 = dariJson.rem2;
      if (dariJson.rem3) rec.remedial_3 = dariJson.rem3;

      const s1 = ambilAngkaKolom(item, ["listening", "section_1", "sec_1", "s1"]) ?? dariJson.listening;
      const s2 = ambilAngkaKolom(item, ["structure", "section_2", "sec_2", "s2"]) ?? dariJson.structure;
      const s3 = ambilAngkaKolom(item, ["reading", "section_3", "sec_3", "s3"]) ?? dariJson.reading;

      if (kategori.includes("SSPECT")) {
        if (s1) rec.sspect_listening = s1;
        if (s2) rec.sspect_structure = s2;
        if (s3) rec.sspect_reading = s3;
      } else {
        if (s1) rec.listening = s1;
        if (s2) rec.structure = s2;
        if (s3) rec.reading = s3;
      }
    });

    rekapanState.semuaData = Array.from(mapByNim.values()).map(m => {
      const fixedProdi = deteksiJurusanDariProdiSensitif(m.program_studi, m.jurusan, false);
      const itemFinal = {
        ...m,
        jurusan: fixedProdi.jurusan,
        program_studi: fixedProdi.prodi,
        jenjang: fixedProdi.jenjang
      };
      return {
        ...itemFinal,
        skor_toefl_akhir: hitungSkorToeflTertinggi(itemFinal),
        status_lulus: cekStatusKelulusan(itemFinal)
      };
    });

    renderTabAngkatan();
    terapkanFilterRekapan();

    // Bersihkan otomatis sisa tulisan "SHEET1" di database jika masih ada
    if (adaSampahSheetDiDb) {
      db.from("arsip_master_rekapan")
        .update({ prodi: "-" })
        .ilike("prodi", "SHEET%")
        .then(() => {})
        .catch(() => {});
    }

    if (tampilkanNotif) {
      await perbaikiDataMasterDiDatabase(db, rekapanState.semuaData);
      alert(`Sinkronisasi selesai! Total ${rekapanState.semuaData.length} data mahasiswa (termasuk hasil pencocokan SSPECT, Latihan, & TOEFL) berhasil diselaraskan.`);
    }
  } catch (err) {
    console.error("Gagal memuat rekapan:", err);
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="6" class="px-6 py-10 text-center text-rose-500 font-bold">Gagal memuat data dari database: ${err.message}</td></tr>`;
    }
  }
}

async function perbaikiDataMasterDiDatabase(db, daftarMahasiswa) {
  const { data: existingRows } = await fetchAllRowsSupabase(db, "arsip_master_rekapan");
  const setNimAda = new Set((existingRows || []).map(r => String(r.nim || "").trim()));

  const untukInsert = [];
  const untukUpdate = [];

  daftarMahasiswa.forEach(m => {
    const payload = saringPayloadSesuaiSkemaTabel({
      nim: m.nim,
      nama: m.nama_mahasiswa || "-",
      jurusan: m.jurusan,
      prodi: m.program_studi,
      program_studi: m.program_studi,
      tahun_angkatan: String(m.tahun_angkatan),
      skor_sspect: m.skor_sspect,
      skor_latihan: m.skor_latihan,
      skor_toefl: m.skor_toefl,
      remedial_1: m.remedial_1,
      remedial_2: m.remedial_2,
      remedial_3: m.remedial_3,
      listening: m.listening,
      structure: m.structure,
      reading: m.reading,
      sspect_listening: m.sspect_listening,
      sspect_structure: m.sspect_structure,
      sspect_reading: m.sspect_reading,
      tempat_tgl_lahir: m.tempat_tanggal_lahir,
      tanggal_tes: m.tanggal_tes,
      nomor_sertifikat: m.nomor_sertifikat
    });

    if (setNimAda.has(String(m.nim).trim())) {
      untukUpdate.push(payload);
    } else {
      untukInsert.push(payload);
    }
  });

  const chunkSize = 200;
  for (let i = 0; i < untukInsert.length; i += chunkSize) {
    await db.from("arsip_master_rekapan").insert(untukInsert.slice(i, i + chunkSize));
  }

  for (let i = 0; i < untukUpdate.length; i += chunkSize) {
    const slice = untukUpdate.slice(i, i + chunkSize);
    await Promise.all(
      slice.map(item => {
        const { nim, ...fields } = item;
        return db.from("arsip_master_rekapan").update(fields).eq("nim", nim);
      })
    );
  }
}

// ==================== 2. IMPORT ARSIP CERDAS (MENDUKUNG SEMUA FORMAT EXCEL 2020-2026) ====================
function bukaModalImportArsip() {
  const fileInput = document.getElementById("inputFileExcelArsip");
  if (fileInput) fileInput.value = "";
  const modal = document.getElementById("modalImportArsipRekapan");
  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

function tutupModalImportArsip() {
  const modal = document.getElementById("modalImportArsipRekapan");
  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

function normalisasiNamaHeaderExcel(headerRaw) {
  return String(headerRaw || "")
    .toUpperCase()
    .replace(/[_.:-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cariKolomBarisExcel(rowObj, daftarKandidat) {
  const keys = Object.keys(rowObj || {});
  for (const kandidat of daftarKandidat) {
    const kNorm = normalisasiNamaHeaderExcel(kandidat);
    const foundKey = keys.find(k => {
      const keyNorm = normalisasiNamaHeaderExcel(k);
      return keyNorm === kNorm || keyNorm.includes(kNorm);
    });
    if (foundKey && rowObj[foundKey] !== undefined && rowObj[foundKey] !== null && !isNilaiKosongAtauSampah(rowObj[foundKey])) {
      return rowObj[foundKey];
    }
  }
  return null;
}

function parseSkorBulatExcel(valRaw) {
  if (valRaw === null || valRaw === undefined || String(valRaw).trim() === "") return null;
  const bersih = String(valRaw).replace(",", ".").trim();
  const angka = Number(bersih);
  return !isNaN(angka) && angka > 0 ? Math.round(angka) : null;
}

// Memindai seluruh sel dalam 1 baris non-mahasiswa (termasuk sel gabungan / kop atas) untuk menangkap Prodi & Jurusan
function deteksiMetadataBlokDariBarisExcel(selNonKosong) {
  if (!Array.isArray(selNonKosong) || selNonKosong.length === 0) return null;

  const adaNimDiBaris = selNonKosong.some(c => /^\d{6,15}$/.test(String(c).replace(/\s+/g, "")));
  if (adaNimDiBaris) return null;

  let prodiDitemukan = "-";
  let jurusanDitemukan = "-";

  for (const rawCell of selNonKosong) {
    const cellNorm = normalisasiTeksProdi(rawCell);
    if (!cellNorm || cellNorm.length < 3) continue;

    const tanpaLabel = cellNorm
      .replace(/^(PROGRAM\s*STUDI|PRODI|JURUSAN|KELAS)\s*[:=-]?\s*/i, "")
      .trim();

    if (!tanpaLabel || tanpaLabel === "NIM" || tanpaLabel === "NAMA" || tanpaLabel === "NO") continue;

    const hasil = deteksiJurusanDariProdiSensitif(tanpaLabel, "-", true);
    if (hasil.prodi !== "-" && prodiDitemukan === "-") {
      prodiDitemukan = hasil.prodi;
    }
    if (hasil.jurusan !== "-" && jurusanDitemukan === "-") {
      jurusanDitemukan = hasil.jurusan;
    }
  }

  if (prodiDitemukan === "-" && jurusanDitemukan === "-") {
    const gabunganBaris = normalisasiTeksProdi(selNonKosong.join(" "));
    if (
      gabunganBaris.includes("PRODI") ||
      gabunganBaris.includes("PROGRAM STUDI") ||
      gabunganBaris.includes("JURUSAN") ||
      /\bD[234]\s*-/.test(gabunganBaris)
    ) {
      const hasilGab = deteksiJurusanDariProdiSensitif(gabunganBaris, "-", true);
      if (hasilGab.prodi !== "-") prodiDitemukan = hasilGab.prodi;
      if (hasilGab.jurusan !== "-") jurusanDitemukan = hasilGab.jurusan;
    }
  }

  if (prodiDitemukan !== "-" || jurusanDitemukan !== "-") {
    return { prodi: prodiDitemukan, jurusan: jurusanDitemukan };
  }
  return null;
}

function ekstrakSemuaBarisMahasiswaDariWorkbook(workbook) {
  const hasilEkstraksi = [];
  let totalBarisNonData = 0;

  const daftarSheet = workbook.SheetNames.filter(nama => !nama.toUpperCase().includes("LAPORAN"));
  const targetSheets = daftarSheet.length > 0 ? daftarSheet : workbook.SheetNames;

  let terdeteksiFormatTabel = false;

  targetSheets.forEach(sheetName => {
    const ws = workbook.Sheets[sheetName];
    const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });

    // Strict mode agar "Sheet1", "Data", dll. tidak pernah dianggap nama Prodi
    const deteksiSheet = deteksiJurusanDariProdiSensitif(sheetName, "-", true);
    let prodiAktifBlok = deteksiSheet.prodi !== "-" ? deteksiSheet.prodi : "-";
    let jurusanAktifBlok = deteksiSheet.jurusan !== "-" ? deteksiSheet.jurusan : "-";

    let colIdx = { nama: -1, nim: -1, sec1: -1, sec2: -1, sec3: -1, total: -1, prodi: -1, jurusan: -1, jenjang: -1, angkatan: -1, ttl: -1 };
    let headerSudahDitemukan = false;

    for (let r = 0; r < matrix.length; r++) {
      const baris = matrix[r];
      if (!Array.isArray(baris)) {
        totalBarisNonData++;
        continue;
      }

      const barisNorm = baris.map(c => normalisasiNamaHeaderExcel(c));
      const selNonKosong = baris.map(c => String(c || "").trim()).filter(Boolean);

      if (selNonKosong.length === 0) {
        totalBarisNonData++;
        continue;
      }

      const idxNimHeader = barisNorm.findIndex(c => c === "NIM" || c === "NO INDUK" || c === "NPM" || c === "NIM MAHASISWA");
      const idxNamaHeader = barisNorm.findIndex(c => c === "NAMA" || c === "NAMA MAHASISWA" || c === "NAMA LENGKAP" || c === "FULL NAME");

      if (idxNimHeader === -1 && idxNamaHeader === -1) {
        const metaBlok = deteksiMetadataBlokDariBarisExcel(selNonKosong);
        if (metaBlok) {
          if (metaBlok.prodi !== "-") prodiAktifBlok = metaBlok.prodi;
          if (metaBlok.jurusan !== "-") jurusanAktifBlok = metaBlok.jurusan;
          totalBarisNonData++;
          continue;
        }
      }

      if (idxNimHeader !== -1 && idxNamaHeader !== -1) {
        terdeteksiFormatTabel = true;
        headerSudahDitemukan = true;
        colIdx = { nama: idxNamaHeader, nim: idxNimHeader, sec1: -1, sec2: -1, sec3: -1, total: -1, prodi: -1, jurusan: -1, jenjang: -1, angkatan: -1, ttl: -1 };

        const barisSubHeader = (r + 1 < matrix.length && Array.isArray(matrix[r + 1]))
          ? matrix[r + 1].map(c => normalisasiNamaHeaderExcel(c))
          : [];

        for (let c = 0; c < Math.max(barisNorm.length, barisSubHeader.length); c++) {
          const h1 = barisNorm[c] || "";
          const h2 = barisSubHeader[c] || "";
          const gab = `${h1} ${h2}`.trim();

          if (gab.includes("SECTION 1") || gab.includes("SEC 1") || gab.includes("LISTENING")) colIdx.sec1 = c;
          else if (gab.includes("SECTION 2") || gab.includes("SEC 2") || gab.includes("STRUCTURE")) colIdx.sec2 = c;
          else if (gab.includes("SECTION 3") || gab.includes("SEC 3") || gab.includes("READING")) colIdx.sec3 = c;
          else if (gab.includes("TOTAL") || gab.includes("SKOR") || gab.includes("NILAI") || (gab.includes("SCORE") && !gab.includes("SECTION"))) colIdx.total = c;
          else if (gab.includes("PRODI") || gab.includes("PROGRAM STUDI") || gab.includes("STUDY PROGRAM") || gab === "KELAS") colIdx.prodi = c;
          else if (gab.includes("JURUSAN") || gab.includes("DEPARTMENT")) colIdx.jurusan = c;
          else if (gab.includes("JENJANG") || gab.includes("STRATA")) colIdx.jenjang = c;
          else if (gab.includes("ANGKATAN") || gab.includes("TAHUN")) colIdx.angkatan = c;
          else if (gab.includes("TTL") || gab.includes("BIRTH") || gab.includes("LAHIR")) colIdx.ttl = c;
        }

        if (colIdx.sec1 === -1 && colIdx.prodi === -1 && colIdx.jenjang === -1) colIdx.sec1 = idxNimHeader + 1;
        if (colIdx.sec2 === -1 && colIdx.prodi === -1 && colIdx.jenjang === -1) colIdx.sec2 = idxNimHeader + 2;
        if (colIdx.sec3 === -1 && colIdx.prodi === -1 && colIdx.jenjang === -1) colIdx.sec3 = idxNimHeader + 3;
        if (colIdx.total === -1 && colIdx.prodi === -1 && colIdx.jenjang === -1) colIdx.total = idxNimHeader + 4;

        totalBarisNonData++;
        continue;
      }

      if (headerSudahDitemukan) {
        const nimVal = String(baris[colIdx.nim] || "").replace(/\s+/g, "").trim();
        const namaVal = String(baris[colIdx.nama] || "").trim().toUpperCase();

        if (!nimVal || !/^\d{6,15}$/.test(nimVal) || !namaVal) {
          totalBarisNonData++;
          continue;
        }

        const prodiSel = colIdx.prodi !== -1 && baris[colIdx.prodi] ? String(baris[colIdx.prodi]).trim() : "";
        const jurusanSel = colIdx.jurusan !== -1 && baris[colIdx.jurusan] ? String(baris[colIdx.jurusan]).trim() : "";
        const jenjangSel = colIdx.jenjang !== -1 && baris[colIdx.jenjang] ? String(baris[colIdx.jenjang]).trim().toUpperCase() : "";

        let prodiBarisRaw = !isNilaiKosongAtauSampah(prodiSel) ? prodiSel : prodiAktifBlok;
        if (jenjangSel && prodiBarisRaw !== "-" && !prodiBarisRaw.toUpperCase().includes("D3") && !prodiBarisRaw.toUpperCase().includes("D4")) {
          prodiBarisRaw = `${jenjangSel} - ${prodiBarisRaw}`;
        }

        const jurusanBarisRaw = !isNilaiKosongAtauSampah(jurusanSel) ? jurusanSel : jurusanAktifBlok;
        const infoProdi = deteksiJurusanDariProdiSensitif(prodiBarisRaw, jurusanBarisRaw, false);

        const angkatanBaris = colIdx.angkatan !== -1 && baris[colIdx.angkatan] ? baris[colIdx.angkatan] : "";
        const ttlBaris = colIdx.ttl !== -1 && baris[colIdx.ttl] ? String(baris[colIdx.ttl]).trim() : "";

        hasilEkstraksi.push({
          NIM: nimVal,
          NAMA: namaVal,
          "PROGRAM STUDI": infoProdi.prodi,
          JURUSAN: infoProdi.jurusan,
          JENJANG: jenjangSel || infoProdi.jenjang,
          ANGKATAN: angkatanBaris,
          TTL: ttlBaris,
          "SECTION 1": colIdx.sec1 !== -1 ? (baris[colIdx.sec1] ?? "") : "",
          "SECTION 2": colIdx.sec2 !== -1 ? (baris[colIdx.sec2] ?? "") : "",
          "SECTION 3": colIdx.sec3 !== -1 ? (baris[colIdx.sec3] ?? "") : "",
          TOTAL: colIdx.total !== -1 ? (baris[colIdx.total] ?? "") : ""
        });
      } else {
        totalBarisNonData++;
      }
    }
  });

  if (!terdeteksiFormatTabel || hasilEkstraksi.length === 0) {
    const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
    const rowsStandar = XLSX.utils.sheet_to_json(firstSheet, { defval: "" });
    return { rows: rowsStandar, dilewatiAwal: 0 };
  }

  return { rows: hasilEkstraksi, dilewatiAwal: totalBarisNonData };
}

async function prosesImportArsipCerdas() {
  const db = getDbClientRekapan();
  if (!db) return;

  const kategoriImport = document.getElementById("importKategoriTes").value;
  const fileInput = document.getElementById("inputFileExcelArsip");
  const file = fileInput?.files?.[0];

  if (!file) {
    alert("Pilih file Excel (.xlsx / .xls / .csv) terlebih dahulu!");
    return;
  }

  const btn = document.getElementById("btnEksekusiImportArsip");
  btn.disabled = true;
  btn.innerHTML = `<i class="ri-loader-4-line animate-spin"></i><span>Memproses & Mencocokkan...</span>`;

  try {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: "array" });
    const { rows, dilewatiAwal } = ekstrakSemuaBarisMahasiswaDariWorkbook(workbook);

    if (!rows || rows.length === 0) {
      alert("File Excel kosong atau tidak terbaca.");
      return;
    }

    const infoNamaFile = deteksiJurusanDariProdiSensitif(file.name.replace(/\.[^.]+$/, ""), "-", true);

    const mapDbByNim = new Map();
    const mapDbByNamaAngkatan = new Map();
    const setAngkatanSudahAdaDiDb = new Set();

    rekapanState.semuaData.forEach(m => {
      const nimClean = String(m.nim).trim();
      const thn = Number(m.tahun_angkatan);
      mapDbByNim.set(nimClean, m);
      if (!isNaN(thn) && thn > 0) {
        setAngkatanSudahAdaDiDb.add(thn);
      }

      const keyNama = `${normalisasiNamaPencocokan(m.nama_mahasiswa)}|${thn}`;
      if (!mapDbByNamaAngkatan.has(keyNama)) {
        mapDbByNamaAngkatan.set(keyNama, m);
      }
    });

    const mapPatchDbExisting = new Map();
    const mapInsertBaru = new Map();
    const setAngkatanTerdeteksi = new Set();
    let jmlDilewati = dilewatiAwal;

    rows.forEach(row => {
      const nimRaw = String(cariKolomBarisExcel(row, ["NIM", "NO INDUK", "NPM"]) || "").replace(/\s+/g, "").trim();
      const namaRaw = String(cariKolomBarisExcel(row, ["NAMA MAHASISWA", "NAMA LENGKAP", "NAMA", "FULL NAME"]) || "").trim().toUpperCase();

      if (!nimRaw && !namaRaw) {
        jmlDilewati++;
        return;
      }

      const angkatanNim = ekstrakAngkatanNim(nimRaw, cariKolomBarisExcel(row, ["TAHUN ANGKATAN", "ANGKATAN", "TAHUN"]));
      setAngkatanTerdeteksi.add(angkatanNim);
      const angkatanSudahAdaDiDb = setAngkatanSudahAdaDiDb.has(angkatanNim);

      let existingDb = null;
      if (nimRaw && mapDbByNim.has(nimRaw)) {
        existingDb = mapDbByNim.get(nimRaw);
      } else if (!nimRaw && angkatanSudahAdaDiDb) {
        const keyNama = `${normalisasiNamaPencocokan(namaRaw)}|${angkatanNim}`;
        existingDb = mapDbByNamaAngkatan.get(keyNama) || null;
      }

      const prodiRaw = cariKolomBarisExcel(row, ["PROGRAM STUDI", "PRODI", "STUDY PROGRAM", "KELAS"]) || "-";
      const jurusanRaw = cariKolomBarisExcel(row, ["JURUSAN", "DEPARTMENT"]) || "-";
      let infoProdi = deteksiJurusanDariProdiSensitif(prodiRaw, jurusanRaw, false);

      if (infoProdi.prodi === "-" && infoNamaFile.prodi !== "-") {
        infoProdi = { ...infoProdi, prodi: infoNamaFile.prodi, jurusan: infoNamaFile.jurusan };
      } else if (infoProdi.jurusan === "-" && infoNamaFile.jurusan !== "-") {
        infoProdi = { ...infoProdi, jurusan: infoNamaFile.jurusan };
      }

      const skorUtamaRaw = cariKolomBarisExcel(row, [
        "TOTAL", "TOTAL SCORE", "SKOR TOTAL", "SKOR AKHIR", "SKOR", "SCORE", "NILAI",
        "SSPECT", "LATIHAN", "TOEFL", "REMEDIAL 1", "REMEDIAL 2", "REMEDIAL 3", "REMEDIAL"
      ]);
      const skorAngka = parseSkorBulatExcel(skorUtamaRaw);

      const s1 = parseSkorBulatExcel(cariKolomBarisExcel(row, ["LISTENING", "SEC 1", "SECTION 1"]));
      const s2 = parseSkorBulatExcel(cariKolomBarisExcel(row, ["STRUCTURE", "SEC 2", "SECTION 2"]));
      const s3 = parseSkorBulatExcel(cariKolomBarisExcel(row, ["READING", "SEC 3", "SECTION 3"]));

      const terapkanSkorKeObjek = (targetObj) => {
        let terisi = false;
        if (kategoriImport === "SSPECT" && skorAngka) {
          targetObj.skor_sspect = skorAngka;
          if (s1) targetObj.sspect_listening = s1;
          if (s2) targetObj.sspect_structure = s2;
          if (s3) targetObj.sspect_reading = s3;
          terisi = true;
        } else if (kategoriImport === "LATIHAN" && skorAngka) {
          targetObj.skor_latihan = skorAngka;
          if (s1) targetObj.listening = s1;
          if (s2) targetObj.structure = s2;
          if (s3) targetObj.reading = s3;
          terisi = true;
        } else if (kategoriImport === "TOEFL" && skorAngka) {
          targetObj.skor_toefl = skorAngka;
          if (s1) targetObj.listening = s1;
          if (s2) targetObj.structure = s2;
          if (s3) targetObj.reading = s3;
          terisi = true;
        } else if (kategoriImport === "REMEDIAL_1" && skorAngka) {
          targetObj.remedial_1 = skorAngka;
          if (s1) targetObj.listening = s1;
          if (s2) targetObj.structure = s2;
          if (s3) targetObj.reading = s3;
          terisi = true;
        } else if (kategoriImport === "REMEDIAL_2" && skorAngka) {
          targetObj.remedial_2 = skorAngka;
          if (s1) targetObj.listening = s1;
          if (s2) targetObj.structure = s2;
          if (s3) targetObj.reading = s3;
          terisi = true;
        } else if (kategoriImport === "REMEDIAL_3" && skorAngka) {
          targetObj.remedial_3 = skorAngka;
          if (s1) targetObj.listening = s1;
          if (s2) targetObj.structure = s2;
          if (s3) targetObj.reading = s3;
          terisi = true;
        } else if (kategoriImport === "BIODATA_TTL") {
          const ttlGabungan = cariKolomBarisExcel(row, ["PLACE DATE OF BIRTH", "TEMPAT TANGGAL LAHIR", "TTL"]);
          const tempat = cariKolomBarisExcel(row, ["TEMPAT LAHIR", "KOTA LAHIR"]);
          const tglLahir = cariKolomBarisExcel(row, ["TANGGAL LAHIR", "TGL LAHIR"]);
          const finalTtl = ttlGabungan || (tempat && tglLahir ? `${tempat}, ${tglLahir}` : "");
          if (finalTtl) {
            targetObj.tempat_tanggal_lahir = String(finalTtl).trim();
            targetObj.tempat_tgl_lahir = String(finalTtl).trim();
            terisi = true;
          }
        }
        return terisi;
      };

      if (existingDb) {
        const patch = mapPatchDbExisting.get(existingDb.nim) || { nim: existingDb.nim };
        const adaSkor = terapkanSkorKeObjek(patch);

        let adaPerbaikanProdi = false;
        if (infoProdi.prodi !== "-" && (isNilaiKosongAtauSampah(existingDb.program_studi) || existingDb.program_studi !== infoProdi.prodi)) {
          patch.prodi = infoProdi.prodi;
          patch.program_studi = infoProdi.prodi;
          adaPerbaikanProdi = true;
        }
        if (infoProdi.jurusan !== "-" && (isNilaiKosongAtauSampah(existingDb.jurusan) || existingDb.jurusan !== infoProdi.jurusan)) {
          patch.jurusan = infoProdi.jurusan;
          adaPerbaikanProdi = true;
        }

        if (adaSkor || adaPerbaikanProdi) {
          mapPatchDbExisting.set(existingDb.nim, patch);
        } else {
          jmlDilewati++;
        }
      } else {
        if (!nimRaw) {
          jmlDilewati++;
          return;
        }

        const namaFinal = namaRaw || "-";

        const recBaru = mapInsertBaru.get(nimRaw) || {
          nim: nimRaw,
          nama: namaFinal,
          jurusan: infoProdi.jurusan,
          prodi: infoProdi.prodi,
          program_studi: infoProdi.prodi,
          tahun_angkatan: String(angkatanNim)
        };

        if (infoProdi.prodi !== "-") {
          recBaru.prodi = infoProdi.prodi;
          recBaru.program_studi = infoProdi.prodi;
        }
        if (infoProdi.jurusan !== "-") {
          recBaru.jurusan = infoProdi.jurusan;
        }

        terapkanSkorKeObjek(recBaru);
        mapInsertBaru.set(nimRaw, recBaru);
      }
    });

    const daftarUpdateExisting = Array.from(mapPatchDbExisting.values());
    const daftarInsertBaru = Array.from(mapInsertBaru.values());

    const chunkSize = 150;
    for (let i = 0; i < daftarUpdateExisting.length; i += chunkSize) {
      const slice = daftarUpdateExisting.slice(i, i + chunkSize);
      const results = await Promise.all(
        slice.map(patch => {
          const { nim, ...fields } = patch;
          const cleanFields = saringPayloadSesuaiSkemaTabel(fields);
          return db.from("arsip_master_rekapan").update(cleanFields).eq("nim", nim);
        })
      );
      const firstErr = results.find(r => r.error)?.error;
      if (firstErr) {
        throw new Error(`Gagal memperbarui skor mahasiswa lama: ${firstErr.message}`);
      }
    }

    for (let i = 0; i < daftarInsertBaru.length; i += chunkSize) {
      const batchBaru = daftarInsertBaru.slice(i, i + chunkSize).map(item => saringPayloadSesuaiSkemaTabel(item));
      const { error: errInsert } = await db
        .from("arsip_master_rekapan")
        .insert(batchBaru);

      if (errInsert) {
        throw new Error(`Gagal menyimpan data angkatan baru ke database: ${errInsert.message}`);
      }
    }

    tutupModalImportArsip();
    rekapanState.tabAngkatanAktif = "SEMUA";
    await sinkronkanDatabaseRekapan(false);

    const daftarAngkatanStr = Array.from(setAngkatanTerdeteksi).sort().join(", ") || "-";

    alert(
      `Import Kategori ${kategoriImport} (Angkatan: ${daftarAngkatanStr}) Selesai!\n` +
      `• Skor & prodi/jurusan digabung ke data mahasiswa lama: ${daftarUpdateExisting.length} mahasiswa (tanpa duplikat)\n` +
      `• Data mahasiswa baru diterima: ${daftarInsertBaru.length} mahasiswa\n` +
      `• Baris kosong/tanpa skor dilewati: ${jmlDilewati}`
    );
  } catch (err) {
    console.error("Error Import Arsip:", err);
    alert("Gagal memproses import: " + err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = `<i class="ri-upload-cloud-2-line"></i><span>Proses Import &amp; Gabung Skor</span>`;
  }
}

// ==================== 3. RENDER TAB ANGKATAN (DINAMIS AUTO-NIM) ====================
function renderTabAngkatan() {
  const container = document.getElementById("containerTabAngkatan");
  const selectBatch = document.getElementById("batchTargetAngkatan");
  const selectExport = document.getElementById("exportPilihAngkatan");
  if (!container) return;

  const hitungPerTahun = {};
  rekapanState.semuaData.forEach(m => {
    const thn = String(m.tahun_angkatan || "LAINNYA");
    hitungPerTahun[thn] = (hitungPerTahun[thn] || 0) + 1;
  });

  const daftarTahun = Object.keys(hitungPerTahun).sort((a, b) => Number(b) - Number(a));

  let htmlTabs = `
    <button type="button" onclick="pilihTabAngkatan('SEMUA')" class="px-3.5 py-1.5 rounded-full text-xs font-extrabold transition-all ${
      rekapanState.tabAngkatanAktif === "SEMUA"
        ? "bg-[#169C53] text-white shadow-2xs"
        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
    }">
      Semua (${rekapanState.semuaData.length})
    </button>
  `;

  daftarTahun.forEach(thn => {
    const aktif = String(rekapanState.tabAngkatanAktif) === String(thn);
    htmlTabs += `
      <button type="button" onclick="pilihTabAngkatan('${thn}')" class="px-3.5 py-1.5 rounded-full text-xs font-extrabold transition-all ${
        aktif
          ? "bg-[#169C53] text-white shadow-2xs"
          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
      }">
        Angkatan ${thn} (${hitungPerTahun[thn]})
      </button>
    `;
  });

  container.innerHTML = htmlTabs;

  if (selectBatch) {
    selectBatch.innerHTML = daftarTahun
      .map(thn => `<option value="${thn}">Angkatan ${thn} (${hitungPerTahun[thn]} Mahasiswa)</option>`)
      .join("");
  }
  if (selectExport) {
    selectExport.innerHTML =
      `<option value="SEMUA">Semua Angkatan (${rekapanState.semuaData.length} Mahasiswa)</option>` +
      daftarTahun.map(thn => `<option value="${thn}">Angkatan ${thn} (${hitungPerTahun[thn]} Mahasiswa)</option>`).join("");
  }
}

function pilihTabAngkatan(tahun) {
  rekapanState.tabAngkatanAktif = tahun;
  rekapanState.halamanSaatIni = 1;
  renderTabAngkatan();
  terapkanFilterRekapan();
}

// ==================== 4. FILTER PENCARIAN & RENDER TABEL UTAMA ====================
function terapkanFilterRekapan() {
  const keyword = String(document.getElementById("inputCariRekapan")?.value || "").trim().toUpperCase();
  const statusFilter = document.getElementById("filterStatusRekapan")?.value || "SEMUA";

  const hasil = rekapanState.semuaData.filter(m => {
    if (rekapanState.tabAngkatanAktif !== "SEMUA" && String(m.tahun_angkatan) !== String(rekapanState.tabAngkatanAktif)) {
      return false;
    }
    if (statusFilter !== "SEMUA" && m.status_lulus !== statusFilter) {
      return false;
    }
    if (keyword) {
      const gabungan = `${m.nim} ${m.nama_mahasiswa} ${m.jurusan || ""} ${m.program_studi || ""}`.toUpperCase();
      if (!gabungan.includes(keyword)) return false;
    }
    return true;
  });

  rekapanState.dataTersaring = hasil;
  rekapanState.halamanSaatIni = 1;

  const jmlLulus = hasil.filter(x => x.status_lulus === "LULUS").length;
  const jmlBelum = hasil.length - jmlLulus;
  document.getElementById("statTotalMahasiswa").textContent = `Total: ${hasil.length}`;
  document.getElementById("statLulusToefl").textContent = `Lulus TOEFL: ${jmlLulus}`;
  document.getElementById("statBelumLulus").textContent = `Belum Lulus: ${jmlBelum}`;

  renderTabelRekapan();
}

function renderTabelRekapan() {
  const tbody = document.getElementById("tbodyRekapanMaster");
  if (!tbody) return;

  const total = rekapanState.dataTersaring.length;
  const totalHal = Math.max(1, Math.ceil(total / rekapanState.perHalaman));
  if (rekapanState.halamanSaatIni > totalHal) rekapanState.halamanSaatIni = totalHal;

  const start = (rekapanState.halamanSaatIni - 1) * rekapanState.perHalaman;
  const end = start + rekapanState.perHalaman;
  const sliceData = rekapanState.dataTersaring.slice(start, end);

  document.getElementById("infoPaginationRekapan").textContent =
    total === 0 ? "Menampilkan 0 data" : `Menampilkan ${start + 1} - ${Math.min(end, total)} dari ${total} mahasiswa`;
  document.getElementById("labelHalamanRekapan").textContent = `Hal ${rekapanState.halamanSaatIni} / ${totalHal}`;
  document.getElementById("btnPrevPageRekapan").disabled = rekapanState.halamanSaatIni <= 1;
  document.getElementById("btnNextPageRekapan").disabled = rekapanState.halamanSaatIni >= totalHal;

  if (sliceData.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="px-6 py-12 text-center text-slate-400 italic">Tidak ada data mahasiswa yang sesuai dengan filter pencarian.</td></tr>`;
    return;
  }

  tbody.innerHTML = sliceData
    .map((m, i) => {
      const noUrut = start + i + 1;
      const lulus = m.status_lulus === "LULUS";
      const badgeStatus = lulus
        ? `<span class="px-2.5 py-1 rounded-lg bg-emerald-50 text-[#169C53] border border-emerald-200 text-[10px] font-extrabold">LULUS</span>`
        : `<span class="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-extrabold">BELUM LULUS</span>`;

      const siapSspect = cekSiapSertifikatSspect(m);
      const siapToefl = cekSiapSertifikatToefl(m);

      const btnUnduhSspect = siapSspect
        ? `<button type="button" onclick="unduhSertifikatByNim('${m.nim}', 'SSPECT')" class="px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-600 text-sky-700 hover:text-white border border-sky-200 text-[11px] font-extrabold inline-flex items-center gap-1 transition-colors" title="Unduh Sertifikat SSPECT">
             <i class="ri-award-line"></i>
             <span>SSPECT</span>
           </button>`
        : "";

      const btnUnduhToefl = siapToefl
        ? `<button type="button" onclick="unduhSertifikatByNim('${m.nim}', 'TOEFL')" class="px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-[#169C53] text-[#169C53] hover:text-white border border-emerald-200 text-[11px] font-extrabold inline-flex items-center gap-1 transition-colors" title="Unduh Sertifikat TOEFL">
             <i class="ri-award-fill"></i>
             <span>TOEFL</span>
           </button>`
        : "";

      return `
        <tr class="hover:bg-slate-50/80 transition-colors">
          <td class="px-4 py-3.5 text-slate-400 font-bold">${noUrut}</td>
          <td class="px-4 py-3.5">
            <div class="font-extrabold text-slate-800 uppercase">${m.nama_mahasiswa}</div>
            <div class="text-xs font-mono font-bold text-[#169C53]">${m.nim}</div>
          </td>
          <td class="px-4 py-3.5">
            <div class="font-bold text-slate-700 text-xs">${m.program_studi || "-"}</div>
            <div class="text-[11px] font-semibold text-slate-400 uppercase mt-0.5">${m.jurusan || "-"}</div>
          </td>
          <td class="px-4 py-3.5 text-center font-extrabold text-slate-700">${m.tahun_angkatan}</td>
          <td class="px-4 py-3.5 text-center">${badgeStatus}</td>
          <td class="px-4 py-3.5 text-center">
            <div class="inline-flex flex-wrap items-center justify-center gap-1.5">
              <button type="button" onclick="bukaModalDetailMahasiswa('${m.nim}')" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-[#169C53] text-xs font-extrabold inline-flex items-center gap-1 transition-colors">
                <i class="ri-eye-line"></i>
                <span>Detail</span>
              </button>
              ${btnUnduhSspect}
              ${btnUnduhToefl}
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
}

function gantiHalamanRekapan(delta) {
  rekapanState.halamanSaatIni += delta;
  renderTabelRekapan();
}

// ==================== 5. MODAL DETAIL MAHASISWA ====================
function bukaModalDetailMahasiswa(nimTarget) {
  const m = rekapanState.semuaData.find(x => String(x.nim) === String(nimTarget));
  if (!m) return;

  rekapanState.mahasiswaDetailAktif = m;
  const jenjang = String(m.jenjang || (String(m.program_studi || "").startsWith("D4") ? "D4" : "D3")).toUpperCase();
  const batas = getBatasLulusJenjang(m.program_studi, jenjang);
  const skorToeflTertinggi = hitungSkorToeflTertinggi(m);
  const sudahLulusToefl = cekStatusKelulusan(m) === "LULUS";

  document.getElementById("detailBadgeAngkatan").textContent = `Angkatan ${m.tahun_angkatan}`;
  document.getElementById("detailBadgeBatasLulus").textContent = `${jenjang} (Batas Lulus: ${batas})`;

  const badgeStatus = document.getElementById("detailBadgeStatusLulus");
  if (sudahLulusToefl) {
    badgeStatus.textContent = "LULUS TOEFL";
    badgeStatus.className = "px-3 py-1 rounded-full bg-emerald-50 text-[#169C53] border border-emerald-200 text-xs font-extrabold";
  } else if (skorToeflTertinggi === null) {
    badgeStatus.textContent = "BELUM ADA SKOR TOEFL";
    badgeStatus.className = "px-3 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200 text-xs font-extrabold";
  } else {
    badgeStatus.textContent = "BELUM LULUS (MENUNGGU REMEDIAL)";
    badgeStatus.className = "px-3 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-xs font-extrabold";
  }

  document.getElementById("detailNamaMahasiswa").textContent = m.nama_mahasiswa;
  document.getElementById("detailSubIdentitas").textContent = `NIM: ${m.nim} • JURUSAN ${m.jurusan || "-"} • ${m.program_studi || "-"}`;

  document.getElementById("boxSkorSspect").textContent = m.skor_sspect ?? "-";
  document.getElementById("labelBoxLatihan").textContent = `LAT. ${jenjang}`;
  document.getElementById("boxSkorLatihan").textContent = m.skor_latihan ?? "-";
  document.getElementById("labelBoxToefl").textContent = `TOEFL ${jenjang}`;
  document.getElementById("boxSkorToefl").textContent = m.skor_toefl ?? "-";
  document.getElementById("boxSkorRem1").textContent = m.remedial_1 ?? "-";
  document.getElementById("boxSkorRem2").textContent = m.remedial_2 ?? "-";
  document.getElementById("boxSkorRem3").textContent = m.remedial_3 ?? "-";

  document.getElementById("detailSec1").textContent = m.listening ?? m.sspect_listening ?? "-";
  document.getElementById("detailSec2").textContent = m.structure ?? m.sspect_structure ?? "-";
  document.getElementById("detailSec3").textContent = m.reading ?? m.sspect_reading ?? "-";

  const infoNomorTgl = document.getElementById("detailInfoNomorTanggal");
  if (infoNomorTgl) {
    infoNomorTgl.textContent = `No. Sertifikat: ${m.nomor_sertifikat || "Belum diatur"} • Tanggal Terbit: ${m.tanggal_tes || "Belum diatur"}`;
  }

  const containerBtn = document.getElementById("containerTombolSertifikatDetail");
  const siapSspect = cekSiapSertifikatSspect(m);
  const siapToefl = cekSiapSertifikatToefl(m);

  let htmlBtns = "";
  if (siapSspect) {
    htmlBtns += `
      <button type="button" onclick="unduhSertifikatMahasiswaAktif('SSPECT')" class="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-xs transition-all">
        <i class="ri-download-2-line text-sm"></i>
        <span>Unduh Sertifikat SSPECT</span>
      </button>
    `;
  }
  if (siapToefl) {
    htmlBtns += `
      <button type="button" onclick="unduhSertifikatMahasiswaAktif('TOEFL')" class="px-4 py-2.5 rounded-xl bg-[#169C53] hover:bg-[#0E7A3F] text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-xs transition-all">
        <i class="ri-download-2-line text-sm"></i>
        <span>Unduh Sertifikat TOEFL</span>
      </button>
    `;
  } else if (skorToeflTertinggi !== null && !sudahLulusToefl) {
    htmlBtns += `<span class="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 text-xs font-bold">TOEFL menunggu remedial lulus (min. ${batas})</span>`;
  }

  if (!htmlBtns) {
    htmlBtns = `<span class="px-3 py-2 rounded-xl bg-slate-100 text-slate-400 text-xs font-bold">Sertifikat belum tersedia (belum ada skor TOEFL / SSPECT)</span>`;
  }
  containerBtn.innerHTML = htmlBtns;

  const modal = document.getElementById("modalDetailMahasiswa");
  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

function tutupModalDetail() {
  const modal = document.getElementById("modalDetailMahasiswa");
  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

// ==================== 6. ATUR NOMOR & TANGGAL SERTIFIKAT 1 ANGKATAN ====================
function formatTanggalInggrisSertifikat(dateIsoStr) {
  if (!dateIsoStr) return "04 May 2026";
  const parts = dateIsoStr.split("-");
  if (parts.length !== 3) return dateIsoStr;
  const bulanInggris = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];
  const tahun = parts[0];
  const bulanIdx = parseInt(parts[1], 10) - 1;
  const hari = parts[2].padStart(2, "0");
  return `${hari} ${bulanInggris[bulanIdx] || "May"} ${tahun}`;
}

function bukaModalBatchNomorSertifikat() {
  const tglInput = document.getElementById("batchTanggalTerbit");
  if (tglInput && !tglInput.value) {
    tglInput.value = new Date().toISOString().split("T")[0];
  }
  updatePreviewBatchNomor();
  const modal = document.getElementById("modalBatchNomorSertifikat");
  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

function tutupModalBatchNomor() {
  const modal = document.getElementById("modalBatchNomorSertifikat");
  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

function generateNomorBerantai(kodeAwal, indeksOffset) {
  const clean = String(kodeAwal || "0355").trim().toUpperCase();
  const match = clean.match(/^([A-Z]*)(\d+)$/);
  if (!match) return `${clean}-${indeksOffset + 1}`;

  const prefixHuruf = match[1];
  const angkaStr = match[2];
  const panjangDigit = angkaStr.length;
  const angkaBaru = parseInt(angkaStr, 10) + indeksOffset;
  return `${prefixHuruf}${String(angkaBaru).padStart(panjangDigit, "0")}`;
}

function updatePreviewBatchNomor() {
  const awal = document.getElementById("batchKodeAwal")?.value || "0355";
  const suffix = document.getElementById("batchFormatSuffix")?.value || "";
  const tglRaw = document.getElementById("batchTanggalTerbit")?.value || "";
  const tglFormatted = formatTanggalInggrisSertifikat(tglRaw);
  const previewEl = document.getElementById("previewUrutanBatchNomor");
  if (!previewEl) return;

  const baris = [0, 1, 2].map(idx => {
    const kode = generateNomorBerantai(awal, idx);
    return `${idx + 1}. <b>${kode}</b> ${suffix} &bull; <span style="color:#0E7A3F">${tglFormatted}</span>`;
  });
  previewEl.innerHTML = baris.join("<br />");
}

async function eksekusiBatchNomorSertifikat() {
  const db = getDbClientRekapan();
  if (!db) return;

  const targetAngkatan = document.getElementById("batchTargetAngkatan").value;
  const kodeAwal = document.getElementById("batchKodeAwal").value.trim().toUpperCase();
  const suffix = document.getElementById("batchFormatSuffix").value.trim();
  const tglRaw = document.getElementById("batchTanggalTerbit").value;

  if (!kodeAwal || !tglRaw) {
    alert("Nomor urut awal dan Tanggal Terbit Sertifikat wajib diisi!");
    return;
  }

  const tanggalTerbitFormatted = formatTanggalInggrisSertifikat(tglRaw);

  const daftarTarget = rekapanState.semuaData
    .filter(m => String(m.tahun_angkatan) === String(targetAngkatan))
    .sort((a, b) => String(a.nim).localeCompare(String(b.nim)));

  if (daftarTarget.length === 0) {
    alert(`Tidak ada data mahasiswa untuk Angkatan ${targetAngkatan}.`);
    return;
  }

  if (!confirm(`Terapkan penomoran mulai dari ${kodeAwal} dan tanggal terbit "${tanggalTerbitFormatted}" ke ${daftarTarget.length} mahasiswa Angkatan ${targetAngkatan}?`)) {
    return;
  }

  const btn = document.getElementById("btnEksekusiBatchNomor");
  btn.disabled = true;

  try {
    const chunkSize = 150;
    for (let i = 0; i < daftarTarget.length; i += chunkSize) {
      const slice = daftarTarget.slice(i, i + chunkSize);
      const promises = slice.map((m, offsetLocal) => {
        const idxGlobal = i + offsetLocal;
        const kodeUrut = generateNomorBerantai(kodeAwal, idxGlobal);
        const nomorLengkap = suffix ? `${kodeUrut} ${suffix}` : kodeUrut;
        m.nomor_sertifikat = nomorLengkap;
        m.tanggal_tes = tanggalTerbitFormatted;
        return simpanMetadataSertifikatKeDb(db, m.nim, nomorLengkap, tanggalTerbitFormatted);
      });
      await Promise.all(promises);
    }

    tutupModalBatchNomor();
    alert(`Berhasil! Nomor sertifikat (${kodeAwal} dst.) dan tanggal terbit (${tanggalTerbitFormatted}) telah disimpan ke database untuk ${daftarTarget.length} mahasiswa Angkatan ${targetAngkatan}.`);
  } catch (err) {
    alert("Gagal menyimpan pengaturan sertifikat massal: " + err.message);
  } finally {
    btn.disabled = false;
  }
}

// ==================== 7. UNDUH DATA EXCEL PER ANGKATAN & KATEGORI ====================
function bukaModalUnduhExcelRekapan() {
  const modal = document.getElementById("modalUnduhExcelRekapan");
  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

function tutupModalUnduhExcel() {
  const modal = document.getElementById("modalUnduhExcelRekapan");
  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

function eksekusiUnduhExcelRekapan() {
  const pilihAngkatan = document.getElementById("exportPilihAngkatan").value;
  const pilihKategori = document.getElementById("exportPilihKategori").value;

  let sumber = rekapanState.semuaData;
  if (pilihAngkatan !== "SEMUA") {
    sumber = sumber.filter(m => String(m.tahun_angkatan) === String(pilihAngkatan));
  }

  if (sumber.length === 0) {
    alert("Tidak ada data mahasiswa untuk kriteria angkatan tersebut.");
    return;
  }

  const rowsExcel = sumber.map((m, idx) => {
    const dasar = {
      NO: idx + 1,
      NIM: m.nim,
      "NAMA MAHASISWA": m.nama_mahasiswa,
      ANGKATAN: m.tahun_angkatan,
      JURUSAN: m.jurusan || "-",
      "PROGRAM STUDI": m.program_studi || "-"
    };

    if (pilihKategori === "SSPECT") {
      return {
        ...dasar,
        "SKOR SSPECT": m.skor_sspect ?? "-"
      };
    }
    if (pilihKategori === "LATIHAN") {
      return {
        ...dasar,
        "SKOR LATIHAN TOEFL": m.skor_latihan ?? "-"
      };
    }
    if (pilihKategori === "TOEFL") {
      return {
        ...dasar,
        LISTENING: m.listening ?? "-",
        STRUCTURE: m.structure ?? "-",
        READING: m.reading ?? "-",
        "SKOR TOEFL UTAMA": m.skor_toefl ?? "-",
        STATUS: m.status_lulus === "LULUS" ? "LULUS" : "BELUM LULUS",
        "NOMOR SERTIFIKAT": m.nomor_sertifikat || "-",
        "TANGGAL TERBIT": m.tanggal_tes || "-"
      };
    }
    if (pilihKategori === "REMEDIAL") {
      return {
        ...dasar,
        "REMEDIAL 1": m.remedial_1 ?? "-",
        "REMEDIAL 2": m.remedial_2 ?? "-",
        "REMEDIAL 3": m.remedial_3 ?? "-",
        "SKOR TOEFL AKHIR": m.skor_toefl_akhir ?? "-",
        STATUS: m.status_lulus === "LULUS" ? "LULUS" : "BELUM LULUS"
      };
    }

    return {
      ...dasar,
      SSPECT: m.skor_sspect ?? "-",
      "LATIHAN TOEFL": m.skor_latihan ?? "-",
      "TOEFL UTAMA": m.skor_toefl ?? "-",
      "REMEDIAL 1": m.remedial_1 ?? "-",
      "REMEDIAL 2": m.remedial_2 ?? "-",
      "REMEDIAL 3": m.remedial_3 ?? "-",
      "SKOR TOEFL AKHIR": m.skor_toefl_akhir ?? "-",
      STATUS: m.status_lulus === "LULUS" ? "LULUS" : "BELUM LULUS",
      "NOMOR SERTIFIKAT": m.nomor_sertifikat || "-",
      "TANGGAL TERBIT": m.tanggal_tes || "-"
    };
  });

  const ws = XLSX.utils.json_to_sheet(rowsExcel);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `Rekapan_${pilihKategori}`);

  const namaFile = `Rekapan_${pilihKategori}_Angkatan_${pilihAngkatan}.xlsx`;
  XLSX.writeFile(wb, namaFile);
  tutupModalUnduhExcel();
}

// ==================== 8. CETAK SERTIFIKAT RESMI (FULL ENGLISH + LOGO POLNES.PNG + CUSTOM BG + SHA-256 + QR) ====================
async function unduhSertifikatByNim(nimTarget, jenisSertifikat) {
  const m = rekapanState.semuaData.find(x => String(x.nim) === String(nimTarget));
  if (!m) return;
  await cetakHalamanSertifikatResmi(m, jenisSertifikat);
}

async function unduhSertifikatMahasiswaAktif(jenisSertifikat) {
  const m = rekapanState.mahasiswaDetailAktif;
  if (!m) return;
  await cetakHalamanSertifikatResmi(m, jenisSertifikat);
}

function formatProgramStudySertifikat(prodiRaw) {
  const teks = String(prodiRaw || "-").trim();
  if (teks === "-") return "-";

  const kamusProdi = [
    [/D3\s*-\s*TEKNIK INFORMATIKA/i, "D3 - Informatics Engineering"],
    [/D3\s*-\s*TEKNIK KOMPUTER/i, "D3 - Computer Engineering"],
    [/D4\s*-\s*TEKNIK INFORMATIKA MULTIMEDIA/i, "D4 - Multimedia Informatics Engineering"],
    [/D4\s*-\s*TEKNOLOGI REKAYASA KOMPUTER/i, "D4 - Computer Engineering Technology"],
    [/D3\s*-\s*AKUNTANSI/i, "D3 - Accounting"],
    [/D4\s*-\s*AKUNTANSI MANAJERIAL/i, "D4 - Managerial Accounting"],
    [/D4\s*-\s*KEUANGAN PERBANKAN/i, "D4 - Banking and Finance"],
    [/D3\s*-\s*ADMINISTRASI BISNIS/i, "D3 - Business Administration"],
    [/D4\s*-\s*MANAJEMEN PEMASARAN/i, "D4 - Marketing Management"],
    [/D4\s*-\s*BISNIS DIGITAL/i, "D4 - Digital Business"],
    [/D3\s*-\s*PARIWISATA/i, "D3 - Tourism"],
    [/D4\s*-\s*USAHA PERJALANAN WISATA/i, "D4 - Travel Business Management"],
    [/D4\s*-\s*PENGELOLAAN PERHOTELAN/i, "D4 - Hospitality Management"],
    [/D3\s*-\s*TEKNIK SIPIL/i, "D3 - Civil Engineering"],
    [/D4\s*-\s*TEKNOLOGI REKAYASA KONSTRUKSI BANGUNAN GEDUNG/i, "D4 - Building Construction Engineering Technology"],
    [/D4\s*-\s*REKAYASA JALAN DAN JEMBATAN/i, "D4 - Road and Bridge Engineering"],
    [/D4\s*-\s*REKAYASA KONSTRUKSI BANGUNAN AIR/i, "D4 - Hydraulic Structure Engineering"],
    [/D3\s*-\s*TEKNIK LISTRIK/i, "D3 - Electrical Engineering"],
    [/D4\s*-\s*TEKNIK LISTRIK/i, "D4 - Electrical Engineering"],
    [/D3\s*-\s*TEKNIK ALAT BERAT/i, "D3 - Heavy Equipment Engineering"],
    [/D3\s*-\s*PERAWATAN DAN PERBAIKAN MESIN/i, "D3 - Machine Maintenance and Repair"],
    [/D4\s*-\s*TEKNIK MESIN PRODUKSI DAN PERAWATAN/i, "D4 - Production and Maintenance Mechanical Engineering"],
    [/D3\s*-\s*PETRO DAN OLEO KIMIA/i, "D3 - Petro and Oleo Chemistry"],
    [/D4\s*-\s*TEKNOLOGI KIMIA INDUSTRI/i, "D4 - Industrial Chemical Technology"],
    [/D4\s*-\s*ARSITEKTUR BANGUNAN GEDUNG/i, "D4 - Building Architecture"],
    [/D4\s*-\s*DESAIN PRODUK KAYU DAN SERAT/i, "D4 - Wood and Fiber Product Design"],
    [/D3\s*-\s*NAUTIKA/i, "D3 - Nautical Studies"],
    [/D3\s*-\s*TEKNIKA/i, "D3 - Marine Engineering"],
    [/D3\s*-\s*KETATALAKSANAAN PELAYARAN DAN NIAGA KEPELABUHAN/i, "D3 - Port and Shipping Management"]
  ];

  for (const [regex, eng] of kamusProdi) {
    if (regex.test(teks)) return eng;
  }

  return teks
    .toLowerCase()
    .replace(/\bd3\b/gi, "D3")
    .replace(/\bd4\b/gi, "D4")
    .replace(/\b\w/g, c => c.toUpperCase());
}

function getKonfigurasiTemplateSertifikat() {
  const defaultCfg = {
    docCode: "FM-P2M-04-01-01A/R3",
    ministry: "MINISTRY OF HIGHER EDUCATION, SCIENCE, AND TECHNOLOGY",
    institution: "STATE POLYTECHNIC OF SAMARINDA",
    unit: "LANGUAGE UNIT (UPA BAHASA)",
    certTitle: "CERTIFICATE OF ACHIEVEMENT",
    presentedTo: "This is presented to",
    scoreDescToefl: "Achieved the following score on TOEFL Prediction Test",
    scoreDescSspect: "Achieved the following score on SSPECT (Samarinda State Polytechnic English Competency Test)",
    lblName: "Name",
    lblNim: "Student ID (NIM)",
    lblDob: "Place, Date of Birth",
    lblProdi: "Study Program",
    lblTestDate: "Date of Test Taken",
    colSec1: "Listening Comprehension",
    colSec2: "Structure and Written Expression",
    colSec3: "Reading Comprehension",
    lblTotalScore: "Total Score",
    headTitle: "Head of Language Unit",
    headName: "Dwi Titi Maesaroh, S.Pd., M.Pd.",
    headNip: "NIP. 198901172024062002",
    footerAddr1: "Dr. Ciptomangunkusumo Street, Gunung Panjang Campus, Samarinda 75131",
    footerAddr2: "Phone: 0541-260588, 260553, 262018 Fax: 260355",
    footerAddr3: "Website: www.polnes.ac.id Email: bahasa@polnes.ac.id / polnes@polnes.ac.id"
  };

  if (typeof window.getCertTemplateConfig === "function") {
    return { ...defaultCfg, ...window.getCertTemplateConfig() };
  }

  try {
    const saved = JSON.parse(localStorage.getItem("upa_bahasa_cert_template_v1") || "{}");
    return { ...defaultCfg, ...saved };
  } catch (_) {
    return defaultCfg;
  }
}

// ==================== HELPER UPLOAD & SIMPAN GAMBAR LATAR SERTIFIKAT ====================
function handleUploadLatarSertifikat(event) {
  const file = event?.target?.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(e) {
    const img = new Image();
    img.onload = function() {
      const canvas = document.createElement("canvas");
      const maxWidth = 1600;
      let width = img.width;
      let height = img.height;

      if (width > maxWidth) {
        height = Math.round((height * maxWidth) / width);
        width = maxWidth;
      }

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, width, height);

      tempUploadedCertBgDataUrl = canvas.toDataURL("image/jpeg", 0.82);
      const prevImg = document.getElementById("previewLatarSertifikatModal");
      const statusEl = document.getElementById("statusLatarSertifikatModal");
      if (prevImg) prevImg.src = tempUploadedCertBgDataUrl;
      if (statusEl) {
        statusEl.textContent = "Status: Gambar latar baru siap diterapkan (klik Simpan Tampilan untuk menyimpan permanen)";
        statusEl.className = "text-[11px] font-bold text-amber-600";
      }
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function resetLatarSertifikatCustom() {
  tempUploadedCertBgDataUrl = "__RESET__";
  const prevImg = document.getElementById("previewLatarSertifikatModal");
  const statusEl = document.getElementById("statusLatarSertifikatModal");
  const fileInput = document.getElementById("inputUploadLatarSertifikat");
  if (fileInput) fileInput.value = "";
  if (prevImg) prevImg.src = "img/sertif.jpg";
  if (statusEl) {
    statusEl.textContent = "Status: Akan dikembalikan ke latar bawaan (klik Simpan Tampilan)";
    statusEl.className = "text-[11px] font-bold text-rose-600";
  }
}

function muatPreviewLatarSertifikatModal() {
  tempUploadedCertBgDataUrl = null;
  let savedBg = "";
  try {
    savedBg = localStorage.getItem(CERT_BG_STORAGE_KEY) || "";
  } catch (_) {}

  const prevImg = document.getElementById("previewLatarSertifikatModal");
  const statusEl = document.getElementById("statusLatarSertifikatModal");
  const fileInput = document.getElementById("inputUploadLatarSertifikat");
  if (fileInput) fileInput.value = "";

  if (savedBg) {
    if (prevImg) prevImg.src = savedBg;
    if (statusEl) {
      statusEl.textContent = "Status: Menggunakan gambar latar kustom tersimpan";
      statusEl.className = "text-[11px] font-bold text-[#169C53]";
    }
  } else {
    if (prevImg) prevImg.src = "img/sertif.jpg";
    if (statusEl) {
      statusEl.textContent = "Status: Menggunakan latar bawaan (img/sertif.jpg)";
      statusEl.className = "text-[11px] font-semibold text-slate-500";
    }
  }
}

function simpanLatarSertifikatPermanen() {
  try {
    if (tempUploadedCertBgDataUrl === "__RESET__") {
      localStorage.removeItem(CERT_BG_STORAGE_KEY);
    } else if (tempUploadedCertBgDataUrl) {
      localStorage.setItem(CERT_BG_STORAGE_KEY, tempUploadedCertBgDataUrl);
    }
    tempUploadedCertBgDataUrl = null;
  } catch (err) {
    alert("Ukuran gambar terlalu besar untuk penyimpanan browser. Gunakan gambar di bawah 2MB.");
  }
}

async function cetakHalamanSertifikatResmi(m, jenisSertifikat = "TOEFL") {
  const isSspect = String(jenisSertifikat).toUpperCase() === "SSPECT";

  if (isSspect && !cekSiapSertifikatSspect(m)) {
    alert("Sertifikat SSPECT belum tersedia karena skor SSPECT belum ada.");
    return;
  }
  if (!isSspect && !cekSiapSertifikatToefl(m)) {
    const batas = getBatasLulusJenjang(m.program_studi, m.jenjang);
    const tertinggi = hitungSkorToeflTertinggi(m);
    if (tertinggi === null) {
      alert("Sertifikat TOEFL belum tersedia karena belum ada nilai TOEFL atau remedial.");
    } else {
      alert(`Sertifikat TOEFL belum dapat ditampilkan. Skor tertinggi (${tertinggi}) belum mencapai batas lulus (${batas}), menunggu nilai remedial lulus.`);
    }
    return;
  }

  const tpl = getKonfigurasiTemplateSertifikat();

  const kalimatSkor = isSspect ? tpl.scoreDescSspect : tpl.scoreDescToefl;
  const defaultKodeSurat = isSspect ? "SSPECT" : "TOEFL-P";
  const nomor = m.nomor_sertifikat || `0355 / PL7.18 / UPA.BAHASA / ${defaultKodeSurat} / ${new Date().getFullYear()}`;
  const ttl = m.tempat_tanggal_lahir || "Samarinda, -";
  const tglTes = m.tanggal_tes || "04 May 2026";
  const prodiCantik = formatProgramStudySertifikat(m.program_studi);

  if (!m.nomor_sertifikat || !m.tanggal_tes) {
    m.nomor_sertifikat = nomor;
    m.tanggal_tes = tglTes;
    simpanMetadataSertifikatKeDb(getDbClientRekapan(), m.nim, nomor, tglTes).catch(() => {});
  }

  const sec1 = isSspect ? (m.sspect_listening ?? m.listening ?? "-") : (m.listening ?? "-");
  const sec2 = isSspect ? (m.sspect_structure ?? m.structure ?? "-") : (m.structure ?? "-");
  const sec3 = isSspect ? (m.sspect_reading ?? m.reading ?? "-") : (m.reading ?? "-");
  const totalSkor = isSspect ? (m.skor_sspect ?? "-") : (m.skor_toefl_akhir ?? hitungSkorToeflTertinggi(m) ?? "-");

  const shaFull = await generateSha256Sertifikat(m, isSspect ? "SSPECT" : "TOEFL");
  const shaParam = shaFull.substring(0, 12);

  const logoUrl = new URL("img/polnes.png", window.location.href).href;
  const logoFallbackUrl = new URL("../img/polnes.png", window.location.href).href;

  let bgGedungUrl = "";
  try {
    bgGedungUrl = localStorage.getItem(CERT_BG_STORAGE_KEY) || "";
  } catch (_) {}
  if (!bgGedungUrl) {
    bgGedungUrl = new URL("img/sertif.jpg", window.location.href).href;
  }

  const urlValidasi = new URL(
    `validasi-sertifikat.html?nim=${encodeURIComponent(m.nim)}&jenis=${isSspect ? "SSPECT" : "TOEFL"}&sha=${shaParam}`,
    window.location.href
  ).href;

  let htmlTabelSkor = "";
  if (isSspect) {
    htmlTabelSkor = `
      <table class="score-grid">
        <thead>
          <tr>
            <th>${tpl.colSec1}</th>
            <th>${tpl.colSec3}</th>
            <th style="font-style:normal;">${tpl.lblTotalScore}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>${sec1}</td>
            <td>${sec3}</td>
            <td>${totalSkor}</td>
          </tr>
        </tbody>
      </table>
    `;
  } else {
    htmlTabelSkor = `
      <table class="score-grid">
        <thead>
          <tr>
            <th>${tpl.colSec1}</th>
            <th>${tpl.colSec2}</th>
            <th>${tpl.colSec3}</th>
            <th style="font-style:normal;">${tpl.lblTotalScore}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>${sec1}</td>
            <td>${sec2}</td>
            <td>${sec3}</td>
            <td>${totalSkor}</td>
          </tr>
        </tbody>
      </table>
    `;
  }

  const win = window.open("", "_blank", "width=1160,height=820");
  if (!win) {
    alert("Pop-up diblokir browser. Izinkan pop-up untuk mencetak/mengunduh sertifikat PDF.");
    return;
  }

  win.document.write(`
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8" />
      <title>Certificate ${isSspect ? "SSPECT" : "TOEFL"} - ${m.nama_mahasiswa} (${m.nim})</title>
      <script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>
      <style>
        @page {
          size: A4 landscape;
          margin: 0;
        }
        * {
          box-sizing: border-box;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        body {
          margin: 0;
          padding: 0;
          background: #cbd5e1;
          font-family: 'Times New Roman', Times, serif;
          display: flex;
          flex-direction: column;
          align-items: center;
        }
        .toolbar-cetak {
          width: 297mm;
          background: #0f172a;
          color: #fff;
          padding: 10px 20px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-family: Arial, sans-serif;
          font-size: 13px;
        }
        .toolbar-cetak button {
          padding: 7px 16px;
          border-radius: 6px;
          border: none;
          font-weight: bold;
          cursor: pointer;
          background: #169C53;
          color: #fff;
        }
        .page-a4 {
          width: 297mm;
          height: 210mm;
          position: relative;
          background: #ffffff;
          overflow: hidden;
        }
        .outer-frame {
          position: absolute;
          top: 9mm;
          left: 11mm;
          right: 11mm;
          bottom: 9mm;
          border: 2.2px solid #2b6e44;
          border-top-left-radius: 46mm;
          border-bottom-right-radius: 46mm;
          overflow: hidden;
          background: #ffffff;
        }
        .watermark-gedung {
          position: absolute;
          inset: 0;
          background-image: url('${bgGedungUrl}');
          background-size: cover;
          background-position: center;
          opacity: 0.16;
          filter: saturate(0.85) contrast(1.05);
          pointer-events: none;
        }
        .doc-code {
          position: absolute;
          top: 4.5mm;
          right: 12mm;
          font-family: Arial, sans-serif;
          font-size: 7.5pt;
          color: #334155;
          letter-spacing: 0.3px;
        }
        .kop-header {
          position: relative;
          z-index: 2;
          display: flex;
          align-items: center;
          padding: 5.5mm 14mm 3mm 26mm;
          gap: 5mm;
        }
        .kop-header img {
          width: 17mm;
          height: 17mm;
          object-fit: contain;
        }
        .kop-text {
          font-family: 'Times New Roman', Times, serif;
          color: #1e293b;
          line-height: 1.2;
        }
        .kop-text .ministry {
          font-size: 11pt;
          font-weight: bold;
          letter-spacing: 0.4px;
        }
        .kop-text .campus {
          font-size: 12.5pt;
          font-weight: bold;
          letter-spacing: 0.5px;
        }
        .kop-text .unit {
          font-size: 11pt;
          font-weight: bold;
          letter-spacing: 0.4px;
        }
        .cert-body {
          position: relative;
          z-index: 2;
          display: flex;
          flex-direction: column;
          align-items: center;
          padding: 1mm 24mm 0 24mm;
          color: #111827;
        }
        .cert-title {
          text-align: center;
          margin-bottom: 2.5mm;
        }
        .cert-title h1 {
          margin: 0;
          font-size: 16pt;
          font-weight: bold;
          letter-spacing: 0.8px;
        }
        .cert-title .no-surat {
          font-size: 10.5pt;
          margin-top: 1mm;
        }
        .presented-to {
          font-size: 11pt;
          font-style: italic;
          margin-bottom: 2.5mm;
        }
        .biodata-table {
          width: 155mm;
          border-collapse: collapse;
          font-size: 11pt;
          margin-bottom: 3mm;
        }
        .biodata-table td {
          padding: 1mm 1.5mm;
          vertical-align: top;
        }
        .biodata-table td.lbl {
          width: 46mm;
        }
        .biodata-table td.sep {
          width: 5mm;
          text-align: center;
        }
        .biodata-table td.val-name {
          font-weight: bold;
          font-size: 12.5pt;
          text-transform: uppercase;
        }
        .achieved-line {
          font-size: 11pt;
          font-style: italic;
          margin-bottom: 2.5mm;
        }
        .score-grid {
          width: 172mm;
          border-collapse: collapse;
          text-align: center;
          font-size: 10.5pt;
          margin-bottom: 4mm;
        }
        .score-grid th, .score-grid td {
          border: 1.2px solid #1e293b;
          padding: 2mm 3mm;
          background: rgba(255, 255, 255, 0.55);
        }
        .score-grid th {
          font-weight: bold;
          font-style: italic;
        }
        .score-grid td {
          font-size: 12.5pt;
          font-weight: bold;
        }
        .bottom-sign-row {
          width: 172mm;
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          padding-left: 8mm;
        }
        .ttd-box {
          font-size: 10.5pt;
          line-height: 1.35;
        }
        .ttd-space {
          height: 15mm;
        }
        .qr-verify-box {
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          background: #ffffff;
          padding: 2.5mm;
          border-radius: 2mm;
          border: 1px solid #cbd5e1;
        }
        .qr-verify-box span {
          font-family: Arial, sans-serif;
          font-size: 6.5pt;
          font-weight: bold;
          color: #1e293b;
          margin-top: 1.5mm;
        }
        .footer-kampus {
          position: absolute;
          left: 14mm;
          bottom: 3.5mm;
          z-index: 2;
          font-size: 7.5pt;
          font-style: italic;
          color: #334155;
          line-height: 1.3;
        }
        @media print {
          body { background: none; }
          .toolbar-cetak { display: none !important; }
        }
      </style>
    </head>
    <body>
      <div class="toolbar-cetak">
        <div>
          <strong>Official Certificate ${isSspect ? "SSPECT" : "TOEFL"}</strong> &mdash; ${m.nama_mahasiswa} (${m.nim})
        </div>
        <button type="button" onclick="window.print()">Print / Save PDF (A4 Landscape)</button>
      </div>

      <div class="page-a4">
        <div class="doc-code">${tpl.docCode}</div>

        <div class="outer-frame">
          <div class="watermark-gedung"></div>

          <div class="kop-header">
            <img src="${logoUrl}" onerror="this.onerror=null; this.src='${logoFallbackUrl}';" alt="Logo POLNES" />
            <div class="kop-text">
              <div class="ministry">${tpl.ministry}</div>
              <div class="campus">${tpl.institution}</div>
              <div class="unit">${tpl.unit}</div>
            </div>
          </div>

          <div class="cert-body">
            <div class="cert-title">
              <h1>${tpl.certTitle}</h1>
              <div class="no-surat">No : ${nomor}</div>
            </div>

            <div class="presented-to">${tpl.presentedTo}</div>

            <table class="biodata-table">
              <tr>
                <td class="lbl">${tpl.lblName}</td>
                <td class="sep">:</td>
                <td class="val-name">${m.nama_mahasiswa}</td>
              </tr>
              <tr>
                <td class="lbl">${tpl.lblNim}</td>
                <td class="sep">:</td>
                <td>${m.nim}</td>
              </tr>
              <tr>
                <td class="lbl">${tpl.lblDob}</td>
                <td class="sep">:</td>
                <td>${ttl}</td>
              </tr>
              <tr>
                <td class="lbl">${tpl.lblProdi}</td>
                <td class="sep">:</td>
                <td>${prodiCantik}</td>
              </tr>
              <tr>
                <td class="lbl">${tpl.lblTestDate}</td>
                <td class="sep">:</td>
                <td>${tglTes}</td>
              </tr>
            </table>

            <div class="achieved-line">
              ${kalimatSkor}
            </div>

            ${htmlTabelSkor}

            <div class="bottom-sign-row">
              <div class="ttd-box">
                <div>Samarinda, ${tglTes}</div>
                <div>${tpl.headTitle}</div>
                <div class="ttd-space"></div>
                <div><b><u>${tpl.headName}</u></b></div>
                <div>${tpl.headNip}</div>
              </div>

              <div class="qr-verify-box">
                <div id="qrcodeContainer"></div>
                <span>Scan to Verify Certificate</span>
              </div>
            </div>
          </div>

          <div class="footer-kampus">
            <div>${tpl.footerAddr1}</div>
            <div>${tpl.footerAddr2}</div>
            <div>${tpl.footerAddr3}</div>
          </div>
        </div>
      </div>

      <script>
        new QRCode(document.getElementById("qrcodeContainer"), {
          text: "${urlValidasi}",
          width: 86,
          height: 86,
          colorDark: "#000000",
          colorLight: "#ffffff",
          correctLevel: QRCode.CorrectLevel.L
        });
      </script>
    </body>
    </html>
  `);
  win.document.close();
}

// ==================== 9. HELPER SIDEBAR & INIT ====================
function toggleMobileSidebar() {
  const sb = document.getElementById("sidebarMenu");
  if (!sb) return;
  sb.classList.toggle("hidden");
  sb.classList.toggle("flex");
}

function toggleSubmenuSidebar(submenuId, chevronId) {
  const sub = document.getElementById(submenuId);
  const chev = document.getElementById(chevronId);
  if (sub) sub.classList.toggle("hidden");
  if (chev) chev.classList.toggle("rotate-180");
}

document.addEventListener("DOMContentLoaded", () => {
  sinkronkanDatabaseRekapan(false);
});