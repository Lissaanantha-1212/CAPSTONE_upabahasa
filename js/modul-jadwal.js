/**
 * MODUL PENJADWALAN - UPA BAHASA POLNES
 * (FULL VERSION UTUH: LIST ANTREAN + PANEL DETAIL NAMA MAHASISWA
 *  + MULTI-SHEET / MULTI-TABEL + PENGUNCIAN BATAS TABEL KETAT
 *  + SKOR HEADER ANTI-NOISE + FILTER STATUS NON-AKTIF / MENGUNDURKAN DIRI
 *  + VALIDASI KETAT ANTI-REUPLOAD & ANTI-DUPLIKAT + PDF LOGO PROPORSIONAL
 *  + DUKUNGAN FORMAT D4 TKI KIMIA / SMT ROMAWI / "KELAS : I / A" / D4 RJJ .xls
 *  + DUKUNGAN D3 & D4 TEKNIK LISTRIK + D4 KEUANGAN PERBANKAN (KP)
 *  + DUKUNGAN HEADER BER-SPASI ("N I M", "N A M A") + "SEMESTER : VII/A"
 *  + ABAIKAN SHEET GENERIK (Sheet1/Sheet2) JIKA ADA SHEET SPESIFIK
 *  + ABAIKAN BLOK CATATAN DOSEN < 13 MHS DI DALAM SHEET YANG PUNYA TABEL UTAMA
 *  + DUKUNGAN D4 AKUNTANSI MANAJERIAL (AKMEN) & PRIORITAS SPESIFIK SEBELUM D3
 *  + DUKUNGAN D3 PARIWISATA (D3 PAR / JURUSAN PARIWISATA) + DISAMBIGUASI UPW
 *  + ABAIKAN SHEET NON-ABSENSI (SERAH TERIMA SERTIFIKAT OMARU) JIKA ADA DAFTAR HADIR)
 *  + DUKUNGAN FILE GABUNGAN MULTI-PRODI (DETEKSI PRODI PER SHEET / PER BLOK)
 *  + DUKUNGAN JURUSAN TI ALL (TI, TK, TIM, TRK) + ALIAS "TEKNIK REKAYASA KOMPUTER"
 *  + FIX REGEX KODE KELAS DALAM KURUNG ("2A (TI)", "2A (TK)", "2A (TIM)", "2C (TRK)")
 *  + BATAS AMAN KOLOM SHEETJS (ANTI KOLOM HANTU > 80) + PAGINATION SUPABASE > 1000 BARIS
 *  + VALIDASI BATCH CEPAT & INSERT PER BATCH (250 BARIS) + PERINGATAN KELAS > 30 MHS
 *  + REKAP JADWAL (TOEFL & SSPECT) MULTI-PERIODE + MATRIX PDF POLNES (SKIP REMEDIAL)
 */

let uploadedMahasiswaList = [];
let selectedKelasFilter = '';
let activeDetailPanelEl = null;

// Ambang minimal mahasiswa untuk membedakan tabel utama vs blok catatan kecil dosen (5-10 mhs)
const MIN_MAHASISWA_TABEL_UTAMA = 13;
const MAX_COLS_SHEET_SCAN = 80;
const SUPABASE_PAGE_SIZE = 1000;
const SUPABASE_INSERT_BATCH_SIZE = 250;
const SUPABASE_IN_CHUNK_SIZE = 200;

/**
 * Baca sheet Excel ke array 2D dengan batas kolom aman (menghindari sheet
 * yang punya sel/format nyasar di kolom jauh, mis. kolom 2235 pada file TI ALL).
 */
function bacaRowsSheetTerbatas(ws, maxCols = MAX_COLS_SHEET_SCAN) {
  if (!ws) return [];
  const opts = { header: 1, defval: '' };
  if (ws['!ref'] && typeof XLSX !== 'undefined' && XLSX.utils && XLSX.utils.decode_range) {
    try {
      const range = XLSX.utils.decode_range(ws['!ref']);
      if (range.e.c >= maxCols) {
        range.e.c = maxCols - 1;
        opts.range = range;
      }
    } catch (_) {}
  }
  return XLSX.utils.sheet_to_json(ws, opts);
}

/**
 * Ambil seluruh baris tabel Supabase melampaui batas default 1.000 baris PostgREST.
 */
async function fetchSemuaBarisSupabase(tableName, selectCols = '*', orderCol = 'id', ascending = true) {
  const hasil = [];
  let from = 0;

  while (true) {
    let query = window.supabaseClient
      .from(tableName)
      .select(selectCols)
      .range(from, from + SUPABASE_PAGE_SIZE - 1);

    if (orderCol) {
      query = query.order(orderCol, { ascending });
    }

    const { data, error } = await query;
    if (error) throw error;
    if (!data || data.length === 0) break;

    hasil.push(...data);
    if (data.length < SUPABASE_PAGE_SIZE) break;
    from += SUPABASE_PAGE_SIZE;
  }

  return hasil;
}

/**
 * Mapping Program Studi (kanonik) + alias & kata kunci pengenal dari header Excel / nama file.
 */
const PRODI_MAP = [
  {
    kode: 'TRKBA',
    jenjang: 'D4',
    value: 'D4 - TEKNOLOGI REKAYASA KONSTRUKSI BANGUNAN AIR',
    aliases: ['D4 - REKAYASA KONSTRUKSI BANGUNAN AIR'],
    keywords: [
      'TEKNOLOGI REKAYASA KONSTRUKSI BANGUNAN AIR',
      'REKAYASA KONSTRUKSI BANGUNAN AIR',
      'KONSTRUKSI BANGUNAN AIR',
      'TRKBA',
      'RKBA'
    ]
  },
  {
    kode: 'TRKBG',
    jenjang: 'D4',
    value: 'D4 - TEKNOLOGI REKAYASA KONSTRUKSI BANGUNAN GEDUNG',
    aliases: ['D4 - TEKNOLOGI REKAYASA KONSTRUKSI BAGUNAN GEDUNG'],
    keywords: [
      'TEKNOLOGI REKAYASA KONSTRUKSI BANGUNAN GEDUNG',
      'TEKNOLOGI REKAYASA KONSTRUKSI BAGUNAN GEDUNG', // typo header di D4 TRKBG.xlsx
      'KONSTRUKSI BANGUNAN GEDUNG',
      'KONSTRUKSI BAGUNAN GEDUNG',
      'TRKBG'
    ]
  },
  {
    kode: 'RJJ',
    jenjang: 'D4',
    value: 'D4 - REKAYASA JALAN DAN JEMBATAN',
    keywords: ['REKAYASA JALAN DAN JEMBATAN', 'JALAN DAN JEMBATAN', 'RJJ', 'TRJJ']
  },
  {
    kode: 'UPW',
    jenjang: 'D4',
    value: 'D4 - USAHA PERJALANAN WISATA',
    keywords: ['USAHA PERJALANAN WISATA', 'UPW']
  },
  {
    kode: 'PAR',
    jenjang: 'D3',
    value: 'D3 - PARIWISATA',
    aliases: [
      'D3 - PARIWISATA',
      'D3 PARIWISATA',
      'D3 - PAR',
      'D3 PAR',
      'D3PAR',
      'PROGRAM STUDI D3 PARIWISATA',
      'PRODI D3 PARIWISATA',
      'PROGRAM STUDI PARIWISATA',
      'PRODI PARIWISATA',
      'JURUSAN PARIWISATA',
      'PARIWISATA'
    ],
    keywords: [
      'PROGRAM STUDI D3 PARIWISATA',
      'PRODI D3 PARIWISATA',
      'D3 - PARIWISATA',
      'D3 PARIWISATA',
      'D3 - PAR',
      'D3 PAR',
      'D3PAR',
      'PARIWISATA',
      'PAR'
    ]
  },
  {
    kode: 'AKM',
    jenjang: 'D4',
    value: 'D4 - AKUNTANSI MANAJERIAL',
    aliases: [
      'D4 - AKUNTANSI MANAJERIAL',
      'D4 AKUNTANSI MANAJERIAL',
      'D4 - AKMEN',
      'D4 AKMEN',
      'S1-TERAPAN AKUNTANSI MANAJERIAL',
      'S1 TERAPAN AKUNTANSI MANAJERIAL',
      'SARJANA TERAPAN AKUNTANSI MANAJERIAL',
      'PROGRAM STUDI AKUNTANSI MANAJERIAL',
      'PRODI AKUNTANSI MANAJERIAL'
    ],
    keywords: [
      'AKUNTANSI MANAJERIAL',
      'D4 AKUNTANSI MANAJERIAL',
      'S1 TERAPAN AKUNTANSI MANAJERIAL',
      'S1-TERAPAN AKUNTANSI MANAJERIAL',
      'SARJANA TERAPAN AKUNTANSI MANAJERIAL',
      'D4 AKMEN',
      'D4 - AKMEN',
      'D4AKMEN',
      'AKMEN',
      'AKM'
    ]
  },
  {
    kode: 'AK',
    jenjang: 'D3',
    value: 'D3 - AKUNTANSI',
    keywords: ['D3 - AKUNTANSI', 'D3 AKUNTANSI', 'PROGRAM STUDI AKUNTANSI']
  },
  {
    kode: 'KPB',
    jenjang: 'D4',
    value: 'D4 - KEUANGAN PERBANKAN',
    aliases: [
      'D4 - KP',
      'D4 KP',
      'KP-SEMST',
      'KP SEMST',
      'KEUANGAN PERBANKAN'
    ],
    keywords: [
      'KEUANGAN PERBANKAN',
      'KP-SEMST',
      'KP SEMST',
      'D4 KP',
      'KPB',
      'KP'
    ]
  },
  {
    kode: 'MP',
    jenjang: 'D4',
    value: 'D4 - MANAJEMEN PEMASARAN',
    keywords: ['MANAJEMEN PEMASARAN']
  },
  {
    kode: 'BD',
    jenjang: 'D4',
    value: 'D4 - BISNIS DIGITAL',
    keywords: ['BISNIS DIGITAL']
  },
  {
    kode: 'KPNK',
    jenjang: 'D3',
    value: 'D3 - KETATALAKSANAAN PELAYARAN DAN NIAGA KEPELABUHAN',
    keywords: ['KETATALAKSANAAN PELAYARAN', 'NIAGA KEPELABUHAN', 'KPNK']
  },
  {
    kode: 'TEK',
    jenjang: 'D3',
    value: 'D3 - TEKNIKA',
    keywords: ['TEKNIKA']
  },
  {
    kode: 'NAU',
    jenjang: 'D3',
    value: 'D3 - NAUTIKA',
    keywords: ['NAUTIKA']
  },
  {
    kode: 'TIM',
    jenjang: 'D4',
    value: 'D4 - TEKNIK INFORMATIKA MULTIMEDIA',
    aliases: [
      'D4 - TEKNIK INFORMATIKA MULTIMEDIA',
      'D4 TEKNIK INFORMATIKA MULTIMEDIA',
      'PROGRAM STUDI D4 TEKNIK INFORMATIKA MULTIMEDIA',
      'PROGRAM STUDI TEKNIK INFORMATIKA MULTIMEDIA'
    ],
    keywords: [
      'PROGRAM STUDI D4 TEKNIK INFORMATIKA MULTIMEDIA',
      'TEKNIK INFORMATIKA MULTIMEDIA',
      'INFORMATIKA MULTIMEDIA',
      'TIM'
    ]
  },
  {
    kode: 'TI',
    jenjang: 'D3',
    value: 'D3 - TEKNIK INFORMATIKA',
    aliases: [
      'D3 - TEKNIK INFORMATIKA',
      'D3 TEKNIK INFORMATIKA',
      'PROGRAM STUDI D3 TEKNIK INFORMATIKA',
      'PROGRAM STUDI TEKNIK INFORMATIKA'
    ],
    keywords: [
      'PROGRAM STUDI D3 TEKNIK INFORMATIKA',
      'D3 - TEKNIK INFORMATIKA',
      'D3 TEKNIK INFORMATIKA',
      'PROGRAM STUDI TEKNIK INFORMATIKA',
      'TEKNIK INFORMATIKA',
      'TI'
    ]
  },
  {
    kode: 'TK',
    jenjang: 'D3',
    value: 'D3 - TEKNIK KOMPUTER',
    aliases: [
      'D3 - TEKNIK KOMPUTER',
      'D3 TEKNIK KOMPUTER',
      'PROGRAM STUDI D3 TEKNIK KOMPUTER',
      'PROGRAM STUDI TEKNIK KOMPUTER'
    ],
    keywords: [
      'PROGRAM STUDI D3 TEKNIK KOMPUTER',
      'D3 - TEKNIK KOMPUTER',
      'D3 TEKNIK KOMPUTER',
      'PROGRAM STUDI TEKNIK KOMPUTER',
      'TEKNIK KOMPUTER',
      'TK'
    ]
  },
  {
    kode: 'TRK',
    jenjang: 'D4',
    value: 'D4 - TEKNOLOGI REKAYASA KOMPUTER',
    aliases: [
      'D4 - TEKNOLOGI REKAYASA KOMPUTER',
      'D4 TEKNOLOGI REKAYASA KOMPUTER',
      'PROGRAM STUDI D4 TEKNOLOGI REKAYASA KOMPUTER',
      'D4 - TEKNIK REKAYASA KOMPUTER',
      'D4 TEKNIK REKAYASA KOMPUTER',
      'PROGRAM STUDI D4 TEKNIK REKAYASA KOMPUTER'
    ],
    keywords: [
      'TEKNOLOGI REKAYASA KOMPUTER',
      'TEKNIK REKAYASA KOMPUTER', // variasi penulisan header di file Jurusan TI ALL
      'REKAYASA KOMPUTER',
      'TRK'
    ]
  },
  {
    kode: 'DPKS',
    jenjang: 'D4',
    value: 'D4 - DESAIN PRODUK KAYU DAN SERAT',
    keywords: ['DESAIN PRODUK KAYU', 'DPKS']
  },
  {
    kode: 'ABG',
    jenjang: 'D4',
    value: 'D4 - ARSITEKTUR BANGUNAN GEDUNG',
    keywords: ['ARSITEKTUR BANGUNAN GEDUNG', 'ABG']
  },
  {
    kode: 'POK',
    jenjang: 'D3',
    value: 'D3 - PETRO DAN OLEO KIMIA',
    keywords: ['PETRO DAN OLEO KIMIA', 'OLEO KIMIA', 'POK']
  },
  {
    kode: 'TKI',
    jenjang: 'D4',
    value: 'D4 - TEKNOLOGI KIMIA INDUSTRI',
    aliases: [
      'S1-TERAPAN TEKNOLOGI KIMIA INDUSTRI',
      'S1 TERAPAN TEKNOLOGI KIMIA INDUSTRI',
      'D4 - TKI',
      'D4 - TKI KIMIA',
      'D4 TEKNOLOGI KIMIA INDUSTRI'
    ],
    keywords: [
      'TEKNOLOGI KIMIA INDUSTRI',
      'S1-TERAPAN TEKNOLOGI KIMIA INDUSTRI',
      'S1 TERAPAN TEKNOLOGI KIMIA INDUSTRI',
      'KIMIA INDUSTRI',
      'TKI KIMIA',
      'D4 TKI',
      'TKI'
    ]
  },
  {
    kode: 'PPM',
    jenjang: 'D3',
    value: 'D3 - PERAWATAN DAN PERBAIKAN MESIN',
    keywords: ['PERAWATAN DAN PERBAIKAN MESIN', 'PPM']
  },
  {
    kode: 'TAB',
    jenjang: 'D3',
    value: 'D3 - TEKNIK ALAT BERAT',
    keywords: ['TEKNIK ALAT BERAT', 'ALAT BERAT', 'TAB']
  },
  {
    kode: 'TMPP',
    jenjang: 'D4',
    value: 'D4 - TEKNIK MESIN PRODUKSI DAN PERAWATAN',
    keywords: ['MESIN PRODUKSI DAN PERAWATAN', 'TMPP']
  },
  {
    kode: 'TL',
    jenjang: 'D3',
    value: 'D3 - TEKNIK LISTRIK',
    variants: {
      D3: 'D3 - TEKNIK LISTRIK',
      D4: 'D4 - TEKNIK LISTRIK'
    },
    aliases: [
      'D3 - TEKNIK LISTRIK',
      'D4 - TEKNIK LISTRIK',
      'D3 TEKNIK LISTRIK',
      'D4 TEKNIK LISTRIK',
      'S1 TERAPAN TEKNIK LISTRIK',
      'S1-TERAPAN TEKNIK LISTRIK',
      'PRODI TEKNIK LISTRIK',
      'PROGRAM STUDI TEKNIK LISTRIK',
      'TEKNIK LISTRIK'
    ],
    keywords: [
      'TEKNIK LISTRIK',
      'PRODI TEKNIK LISTRIK',
      'PROGRAM STUDI TEKNIK LISTRIK',
      'D3 TEKNIK LISTRIK',
      'D4 TEKNIK LISTRIK',
      'LISTRIK',
      'TL'
    ]
  },
  {
    kode: 'TRPE',
    jenjang: 'D4',
    value: 'D4 - TEKNOLOGI REKAYASA PEMBANGKIT ENERGI',
    keywords: ['PEMBANGKIT ENERGI', 'TRPE']
  }
];

document.addEventListener('DOMContentLoaded', async () => {
  const today = new Date().toISOString().split('T')[0];
  const dateInput = document.getElementById('inputTanggalUjian');
  if (dateInput) dateInput.value = today;

  initDynamicSesiListener();
  initDynamicSemesterByProdi();
  bersihkanTombolSemuaKelasStatik();

  await loadAntreanDariSupabase();
  await loadHistoriJadwalDariSupabase();
  ensureTombolRekapDiHistori();

  const fileInput = document.getElementById('excelFileInput');
  if (fileInput) {
    fileInput.addEventListener('change', handleExcelUpload);
  }
});

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeJsAttr(str) {
  return String(str ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/"/g, '&quot;');
}

function normalisasiTeks(val) {
  return String(val ?? '')
    .replace(/[\u200B-\u200D\uFEFF\u00A0]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalisasiNim(val) {
  return normalisasiTeks(val).replace(/\.0+$/, '').replace(/\s+/g, '');
}

function isNamaSheetGenerik(sheetName) {
  const clean = normalisasiTeks(sheetName).toUpperCase();
  return /^SHEET\s*\d*$/.test(clean);
}

function isSheetNonAbsensi(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return false;
  const batas = Math.min(rows.length, 10);
  const judulText = rows
    .slice(0, batas)
    .map(r => (r || []).map(c => normalisasiTeks(c)).filter(Boolean).join(' '))
    .filter(Boolean)
    .join(' ')
    .toUpperCase();
  return /\b(?:DAFTAR\s+SERAH\s*TERIMA|SERAH\s*TERIMA\s+SERTIFIKAT|SERTIFIKAT\s+OMARU)\b/.test(judulText);
}

function bersihkanTombolSemuaKelasStatik() {
  const buttons = document.querySelectorAll('button, span, div');
  buttons.forEach(el => {
    if (el.children.length === 0 && el.innerText && el.innerText.includes('Semua Kelas')) {
      el.remove();
    }
  });
}

function initDynamicSesiListener() {
  const selectJenisTes = document.getElementById('selectJenisTes');
  const selectSesi = document.getElementById('selectSesi');

  if (selectJenisTes && selectSesi) {
    selectJenisTes.addEventListener('change', (e) => {
      const jenis = e.target.value;
      selectSesi.innerHTML = '';

      if (jenis === 'TOEFL') {
        selectSesi.innerHTML = `
          <option value="SESI 1 (08.00 - 10.00 WITA)">SESI 1 (08.00 - 10.00 WITA)</option>
          <option value="SESI 2 (10.00 - 12.00 WITA)">SESI 2 (10.00 - 12.00 WITA)</option>
          <option value="SESI 3 (14.00 - 16.00 WITA)">SESI 3 (14.00 - 16.00 WITA)</option>
        `;
      } else if (jenis === 'SSPECT') {
        selectSesi.innerHTML = `
          <option value="SESI 1 (08.00 - 10.30 WITA)">SESI 1 (08.00 - 10.30 WITA)</option>
          <option value="SESI 2 (10.30 - 13.00 WITA)">SESI 2 (10.30 - 13.00 WITA)</option>
          <option value="SESI 3 (14.00 - 16.30 WITA)">SESI 3 (14.00 - 16.30 WITA)</option>
        `;
      }
    });
  }
}

function updateOpsiSemesterDariProdi(prodiText, semesterTerpilih = '') {
  const selectSemester = document.getElementById('selectSemester');
  if (!selectSemester) return;

  const pUpper = String(prodiText || '').toUpperCase();
  const maxSem = pUpper.startsWith('D3') ? 6 : 8;

  let html = '';
  for (let i = 1; i <= maxSem; i++) {
    html += `<option value="${i}">Semester ${i}</option>`;
  }
  selectSemester.innerHTML = html;

  if (semesterTerpilih && Number(semesterTerpilih) >= 1 && Number(semesterTerpilih) <= maxSem) {
    selectSemester.value = String(semesterTerpilih);
  }
}

function initDynamicSemesterByProdi() {
  const selectProdi = document.getElementById('selectProdi');
  if (selectProdi) {
    selectProdi.addEventListener('change', (e) => {
      if (e.target.value && !e.target.value.startsWith('__MULTI__')) {
        updateOpsiSemesterDariProdi(e.target.value);
      }
    });
  }
}

function handleSelectFileClick() {
  const fileInput = document.getElementById('excelFileInput');
  if (fileInput) fileInput.click();
}

/* ============================================================================
 * HELPER DETEKSI PRODI, HEADER TABEL, BATAS TABEL KETAT, & FILTER NON-AKTIF
 * ============================================================================ */

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function deteksiJenjangDariTeks(...sumber) {
  const gabungan = sumber
    .map(s => normalisasiTeks(s).toUpperCase().replace(/[\s_\-./]+/g, ' '))
    .join(' ');
  if (/\b(D4|D\s*IV|S1\s*TERAPAN|SARJANA\s+TERAPAN)\b/.test(gabungan)) return 'D4';
  if (/\b(D3|D\s*III|AHLI\s+MADYA)\b/.test(gabungan)) return 'D3';
  return '';
}

function resolveNilaiProdiDenganJenjang(entry, jenjangHint) {
  if (!entry) return '';
  if (entry.variants && jenjangHint && entry.variants[jenjangHint]) {
    return entry.variants[jenjangHint];
  }
  return entry.value;
}

function cariEntryProdiDariTeks(teks) {
  const upper = normalisasiTeks(teks)
    .toUpperCase()
    .replace(/[^A-Z0-9\s\-]/g, ' ')
    .replace(/\s+/g, ' ');
  if (!upper) return null;

  for (const entry of PRODI_MAP) {
    if (upper === entry.value.toUpperCase()) return entry;
    if (entry.variants && Object.values(entry.variants).some(v => upper === v.toUpperCase())) return entry;
    if (entry.aliases && entry.aliases.some(a => upper === a.toUpperCase())) return entry;
  }

  let bestEntry = null;
  let bestScore = -1;

  for (let i = 0; i < PRODI_MAP.length; i++) {
    const entry = PRODI_MAP[i];
    for (const kw of entry.keywords) {
      const kwClean = kw
        .toUpperCase()
        .replace(/[^A-Z0-9\s\-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!kwClean) continue;

      let matched = false;
      if (kwClean.length <= 5) {
        const re = new RegExp(`(^|[\\s\\-\\(\\)])${escapeRegex(kwClean)}([\\s\\-\\(\\)]|$)`);
        matched = re.test(upper);
      } else {
        matched = upper.includes(kwClean);
      }

      if (matched) {
        // Hilangkan prefix generik agar 'AKUNTANSI MANAJERIAL' menang atas 'PROGRAM STUDI AKUNTANSI'
        const coreKw = kwClean.replace(/^(?:PROGRAM\s+STUDI|PRODI|JURUSAN)\s+/, '').trim();
        const score = coreKw.length * 1000 + (PRODI_MAP.length - i);
        if (score > bestScore) {
          bestScore = score;
          bestEntry = entry;
        }
      }
    }
  }
  return bestEntry;
}

function perbaikiDisambiguasiAkuntansi(found, rowText, headerBlockText, fileClean, sheetSample) {
  if (!found || found.kode !== 'AK') return found;

  const normSp = (s) => normalisasiTeks(s).toUpperCase().replace(/[\s_\-./]+/g, ' ');
  const rowNorm = normSp(rowText);
  const fileNorm = normSp(fileClean);
  const sheetNorm = normSp(sheetSample);
  const headerNorm = normSp(headerBlockText);
  const konteksRowFileSheet = `${rowNorm} ${fileNorm} ${sheetNorm}`;

  // Jika eksplisit tertulis D3 / D-III / Ahli Madya, tetap D3 - AKUNTANSI
  if (/\b(D3|D\s*III|AHLI\s+MADYA)\b/.test(konteksRowFileSheet)) return found;

  // Cek D4 - KEUANGAN PERBANKAN lebih dulu agar tidak tertelan menjadi AK/AKM
  if (
    /\bKEUANGAN\s+(?:DAN\s+)?PERBANKAN\b/.test(`${headerNorm} ${konteksRowFileSheet}`) ||
    /\b(KPB|KP)\b/.test(`${fileNorm} ${sheetNorm}`)
  ) {
    return PRODI_MAP.find(p => p.kode === 'KPB') || found;
  }

  // Jika ada indikasi AKUNTANSI MANAJERIAL / AKMEN / D4 / S1 TERAPAN, arahkan ke D4 - AKUNTANSI MANAJERIAL
  if (
    /\b(AKUNTANSI\s+MANAJERIAL|AKMEN|D4AKMEN|AKM)\b/.test(`${headerNorm} ${konteksRowFileSheet}`) ||
    deteksiJenjangDariTeks(rowText, headerBlockText, fileClean, sheetSample) === 'D4'
  ) {
    return PRODI_MAP.find(p => p.kode === 'AKM') || found;
  }

  return found;
}

function perbaikiDisambiguasiPariwisata(found, rowText, headerBlockText, fileClean, sheetSample) {
  if (!found || found.kode !== 'PAR') return found;

  const normSp = (s) => normalisasiTeks(s).toUpperCase().replace(/[\s_\-./]+/g, ' ');
  const rowNorm = normSp(rowText);
  const fileNorm = normSp(fileClean);
  const sheetNorm = normSp(sheetSample);
  const headerNorm = normSp(headerBlockText);
  const konteksSemua = `${headerNorm} ${rowNorm} ${fileNorm} ${sheetNorm}`;

  // Jika baris/file secara eksplisit menyebut D3 PAR / D3 PARIWISATA, tetap D3 - PARIWISATA
  if (/\bD3\s+(?:PARIWISATA|PAR)\b|\bD3PAR\b/.test(`${rowNorm} ${fileNorm}`)) {
    return found;
  }

  // Jika header/file mengandung UPW / Usaha Perjalanan Wisata, arahkan ke D4 - USAHA PERJALANAN WISATA
  if (/\b(USAHA\s+PERJALANAN\s+WISATA|PERJALANAN\s+WISATA|UPW)\b/.test(konteksSemua)) {
    return PRODI_MAP.find(p => p.kode === 'UPW') || found;
  }

  return found;
}

function perbaikiDisambiguasiProdi(found, rowText, headerBlockText, fileClean, sheetSample) {
  let hasil = perbaikiDisambiguasiAkuntansi(found, rowText, headerBlockText, fileClean, sheetSample);
  hasil = perbaikiDisambiguasiPariwisata(hasil, rowText, headerBlockText, fileClean, sheetSample);
  return hasil;
}

function deteksiProdiOtomatis(workbook, fileName, prodiDropdownValue) {
  if (prodiDropdownValue) {
    const entry = cariEntryProdiDariTeks(prodiDropdownValue);
    return {
      kode: entry ? entry.kode : '',
      namaProdi: entry && entry.kode === 'TRKBA' ? entry.value : prodiDropdownValue,
      entry
    };
  }

  const sheetSample = (workbook.SheetNames || []).slice(0, 3).join(' ');
  const fileClean = String(fileName || '').replace(/\.[^.]+$/, '');
  const jenjangAwal = deteksiJenjangDariTeks(fileName, sheetSample);

  // 1. Pindai baris judul di hingga 3 sheet pertama yang berisi data
  let sheetTerpindai = 0;
  for (let s = 0; s < workbook.SheetNames.length && sheetTerpindai < 3; s++) {
    const ws = workbook.Sheets[workbook.SheetNames[s]];
    if (!ws) continue;
    const rows = bacaRowsSheetTerbatas(ws);
    if (!rows || rows.length === 0) continue;
    sheetTerpindai++;

    const batasScan = Math.min(rows.length, 25);
    const headerBlockText = rows
      .slice(0, batasScan)
      .map(r => (r || []).map(c => normalisasiTeks(c)).filter(Boolean).join(' '))
      .filter(Boolean)
      .join(' ');

    for (let r = 0; r < batasScan; r++) {
      const rowText = (rows[r] || []).map(c => normalisasiTeks(c)).filter(Boolean).join(' ');
      if (REGEX_BARIS_PRODI.test(rowText)) {
        const rawFound = cariEntryProdiDariTeks(rowText);
        if (rawFound) {
          const found = perbaikiDisambiguasiProdi(rawFound, rowText, headerBlockText, fileClean, sheetSample);
          const jHint = deteksiJenjangDariTeks(rowText, headerBlockText, fileName, sheetSample);
          return {
            kode: found.kode,
            namaProdi: resolveNilaiProdiDenganJenjang(found, jHint),
            entry: found
          };
        }
      }
    }
  }

  // 2. Fallback nama file
  const foundByFile = cariEntryProdiDariTeks(fileClean);
  if (foundByFile) {
    const fixedByFile = perbaikiDisambiguasiProdi(foundByFile, fileClean, '', fileClean, sheetSample);
    return {
      kode: fixedByFile.kode,
      namaProdi: resolveNilaiProdiDenganJenjang(fixedByFile, jenjangAwal),
      entry: fixedByFile
    };
  }

  // Fallback nama file "D4 AKUNTANSI" tanpa kata MANAJERIAL
  const fileNorm = normalisasiTeks(fileClean).toUpperCase().replace(/[\s_\-./]+/g, ' ');
  if (jenjangAwal === 'D4' && /\bAKUNTANSI\b/.test(fileNorm) && !/\b(KEUANGAN|PERBANKAN|KP|KPB)\b/.test(fileNorm)) {
    const akmEntry = PRODI_MAP.find(p => p.kode === 'AKM');
    if (akmEntry) {
      return { kode: akmEntry.kode, namaProdi: akmEntry.value, entry: akmEntry };
    }
  }

  // 3. Fallback nama sheet (cek hingga 4 sheet pertama)
  for (let s = 0; s < Math.min(workbook.SheetNames.length, 4); s++) {
    const sheetNama = workbook.SheetNames[s];
    const foundBySheet = cariEntryProdiDariTeks(sheetNama);
    if (foundBySheet) {
      const fixedBySheet = perbaikiDisambiguasiProdi(foundBySheet, sheetNama, '', fileClean, sheetSample);
      return {
        kode: fixedBySheet.kode,
        namaProdi: resolveNilaiProdiDenganJenjang(fixedBySheet, jenjangAwal),
        entry: fixedBySheet
      };
    }
  }

  return null;
}

const REGEX_BARIS_PRODI = /PROGRAM\s*STUDI|PRODI|JURUSAN|S1[\s\-]*TERAPAN|LISTRIK|KEUANGAN\s+PERBANKAN|AKUNTANSI\s+MANAJERIAL|\bAKMEN\b|PARIWISATA|\bD3\s*[\-_]?\s*PAR\b|USAHA\s+PERJALANAN\s+WISATA|\bUPW\b|TEKNIK\s+INFORMATIKA|TEKNIK\s+KOMPUTER|INFORMATIKA\s+MULTIMEDIA|REKAYASA\s+KOMPUTER/i;

/**
 * Deteksi Program Studi spesifik untuk satu blok/sheet (mendukung file gabungan multi-prodi).
 * Prioritas: header di blok -> header atas sheet -> nama sheet -> fallback workbook.
 */
function deteksiProdiDariBlok(rows, startRowIdx, endRowIdx, sheetName, fileClean, jenjangFile, fallbackWorkbook = null) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const start = Math.max(0, startRowIdx || 0);
  const stop = Math.min(safeRows.length, endRowIdx || safeRows.length);

  const pindaiRentang = (fromRow, toRow) => {
    const rFrom = Math.max(0, fromRow);
    const rTo = Math.min(safeRows.length, toRow);
    if (rTo <= rFrom) return null;

    const headerBlockText = safeRows
      .slice(rFrom, rTo)
      .map(r => (r || []).map(c => normalisasiTeks(c)).filter(Boolean).join(' '))
      .filter(Boolean)
      .join(' ');

    for (let r = rFrom; r < rTo; r++) {
      const rowText = (safeRows[r] || []).map(c => normalisasiTeks(c)).filter(Boolean).join(' ');
      if (!rowText || !REGEX_BARIS_PRODI.test(rowText)) continue;

      const rawFound = cariEntryProdiDariTeks(rowText);
      if (rawFound) {
        const found = perbaikiDisambiguasiProdi(rawFound, rowText, headerBlockText, fileClean, sheetName);
        const jHint = deteksiJenjangDariTeks(rowText, headerBlockText, sheetName, fileClean) || jenjangFile;
        return {
          kode: found.kode,
          namaProdi: resolveNilaiProdiDenganJenjang(found, jHint),
          entry: found,
          sumber: 'header'
        };
      }
    }
    return null;
  };

  // 1. Pindai judul tepat di atas blok tabel (hingga 25 baris)
  const batasBlokScan = Math.min(stop, start + 25);
  const dariBlok = pindaiRentang(start, batasBlokScan);
  if (dariBlok) return dariBlok;

  // 2. Untuk multi-tabel di mana header prodi hanya tertulis di bagian paling atas sheet
  if (start > 0) {
    const dariAtasSheet = pindaiRentang(0, Math.min(15, start));
    if (dariAtasSheet) return dariAtasSheet;
  }

  // 3. Fallback nama sheet (mis. "2A (TK)", "2B (TIM)", "2A TRK")
  if (sheetName) {
    const foundBySheet = cariEntryProdiDariTeks(sheetName);
    if (foundBySheet) {
      const topSheetText = safeRows
        .slice(0, Math.min(safeRows.length, 15))
        .map(r => (r || []).map(c => normalisasiTeks(c)).filter(Boolean).join(' '))
        .filter(Boolean)
        .join(' ');
      const fixedBySheet = perbaikiDisambiguasiProdi(foundBySheet, sheetName, topSheetText, fileClean, sheetName);
      const jHint = deteksiJenjangDariTeks(sheetName, topSheetText, fileClean) || jenjangFile;
      return {
        kode: fixedBySheet.kode,
        namaProdi: resolveNilaiProdiDenganJenjang(fixedBySheet, jHint),
        entry: fixedBySheet,
        sumber: 'sheet'
      };
    }
  }

  // 4. Fallback tingkat workbook (untuk file 1-prodi yang tidak mengulang judul prodi di setiap sheet)
  if (fallbackWorkbook && fallbackWorkbook.namaProdi) {
    return {
      kode: fallbackWorkbook.kode || '',
      namaProdi: fallbackWorkbook.namaProdi,
      entry: fallbackWorkbook.entry || null,
      sumber: 'workbook'
    };
  }

  return null;
}

function bersihkanOpsiMultiProdiDropdown() {
  const selectProdi = document.getElementById('selectProdi');
  if (!selectProdi) return;
  selectProdi.querySelectorAll('option[data-multi-prodi="true"]').forEach(o => o.remove());
}

function sinkronkanDropdownProdi(deteksiProdi) {
  const selectProdi = document.getElementById('selectProdi');
  if (!selectProdi || !deteksiProdi) return;
  bersihkanOpsiMultiProdiDropdown();

  const kandidat = [deteksiProdi.namaProdi];
  if (deteksiProdi.entry && Array.isArray(deteksiProdi.entry.aliases)) {
    kandidat.push(...deteksiProdi.entry.aliases);
  }

  const normKey = (s) => normalisasiTeks(s).toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
  const options = Array.from(selectProdi.options).filter(o => !o.disabled);
  const jenjangTarget = deteksiJenjangDariTeks(deteksiProdi.namaProdi);

  for (const val of kandidat) {
    const opt = options.find(o => o.value.toUpperCase() === val.toUpperCase());
    if (opt) {
      selectProdi.value = opt.value;
      updateOpsiSemesterDariProdi(opt.value);
      return;
    }
  }

  for (const val of kandidat) {
    const targetNorm = normKey(val);
    const opt = options.find(o => o.value && normKey(o.value) === targetNorm);
    if (opt) {
      selectProdi.value = opt.value;
      updateOpsiSemesterDariProdi(opt.value);
      return;
    }
  }

  if (deteksiProdi.kode) {
    const matchesKode = options.filter(o => {
      if (!o.value) return false;
      const entryOpt = cariEntryProdiDariTeks(o.value) || cariEntryProdiDariTeks(o.textContent);
      return entryOpt && entryOpt.kode === deteksiProdi.kode;
    });
    const opt = (jenjangTarget && matchesKode.find(o => o.value.toUpperCase().startsWith(jenjangTarget)))
      || matchesKode[0];
    if (opt) {
      selectProdi.value = opt.value;
      updateOpsiSemesterDariProdi(opt.value);
    }
  }
}

function romanToInt(roman) {
  const map = { I: 1, V: 5, X: 10 };
  const s = String(roman || '').toUpperCase().trim();
  if (!/^[IVX]+$/.test(s)) return null;
  let total = 0;
  for (let i = 0; i < s.length; i++) {
    const cur = map[s[i]] || 0;
    const next = map[s[i + 1]] || 0;
    total += cur < next ? -cur : cur;
  }
  return total > 0 && total <= 14 ? total : null;
}

function parseSemesterToken(token) {
  const t = normalisasiTeks(token).toUpperCase();
  if (!t) return null;
  if (/^\d{1,2}$/.test(t)) {
    const n = parseInt(t, 10);
    return n >= 1 && n <= 14 ? n : null;
  }
  return romanToInt(t);
}

function ekstrakInfoJudulBlok(rows, startRowIdx, endRowIdx, sheetName) {
  const infoLines = [];
  for (let r = Math.max(0, startRowIdx); r < Math.min(rows.length, endRowIdx); r++) {
    const joined = (rows[r] || []).slice(0, 18).map(c => normalisasiTeks(c)).filter(Boolean).join(' ');
    if (/SEMESTER|\bSMT\b|\bSEM\b|KELAS|\bKLS\b|DAFTAR\s+HADIR|PRESENSI|ABSENSI/i.test(joined)) {
      infoLines.push(joined);
    }
  }
  const infoText = infoLines.join(' ').replace(/\s+/g, ' ').trim();

  let hurufKelas = '';
  let semester = null;

  for (let i = infoLines.length - 1; i >= 0; i--) {
    const line = infoLines[i];

    if (!hurufKelas || !semester) {
      const mKlsSep = line.match(/\b(?:KELAS|KLS)\b\s*[:=\-]?\s*(?:SEMESTER|SMT|SEM)?\.?\s*(?:GANJIL|GENAP)?\s*([IVX]{1,4}|\d{1,2})\s*(?:[\/\-]\s*|\s+)([A-Z])(?!\.)\b/i);
      const mKlsNoSp = line.match(/\b(?:KELAS|KLS)\b\s*[:=\-]?\s*(?:(\d{1,2})([A-Z])|([IVX]{1,4})([A-HJ-UW-Z]))(?!\.)\b/i);
      const mSemKlsNum = line.match(/\b(?:SEMESTER|SMT|SEM)\.?\s*[:=\-]?\s*(?:GANJIL|GENAP)?\s*(\d{1,2})\s*(?:[\/\-]\s*([A-Z])|\s+([A-Z])|([A-Z]))(?!\.)\b/i);
      const mSemKlsRom = line.match(/\b(?:SEMESTER|SMT|SEM)\.?\s*[:=\-]?\s*(?:GANJIL|GENAP)?\s*([IVX]{1,4})\s*(?:[\/\-]\s*([A-Z])|\s+([A-HJ-UW-Z])|([A-HJ-UW-Z]))(?!\.)\b/i);

      if (mKlsSep) {
        const semC = parseSemesterToken(mKlsSep[1]);
        if (semC) {
          if (!semester) semester = semC;
          if (!hurufKelas) hurufKelas = mKlsSep[2].toUpperCase();
        }
      } else if (mKlsNoSp) {
        const semTok = mKlsNoSp[1] || mKlsNoSp[3];
        const hurufTok = mKlsNoSp[2] || mKlsNoSp[4];
        const semC = parseSemesterToken(semTok);
        if (semC) {
          if (!semester) semester = semC;
          if (!hurufKelas) hurufKelas = hurufTok.toUpperCase();
        }
      } else if (mSemKlsNum) {
        const semC = parseSemesterToken(mSemKlsNum[1]);
        const hurufTok = mSemKlsNum[2] || mSemKlsNum[3] || mSemKlsNum[4];
        if (semC) {
          if (!semester) semester = semC;
          if (!hurufKelas && hurufTok) hurufKelas = hurufTok.toUpperCase();
        }
      } else if (mSemKlsRom) {
        const semC = parseSemesterToken(mSemKlsRom[1]);
        const hurufTok = mSemKlsRom[2] || mSemKlsRom[3] || mSemKlsRom[4];
        if (semC) {
          if (!semester) semester = semC;
          if (!hurufKelas && hurufTok) hurufKelas = hurufTok.toUpperCase();
        }
      }
    }

    if (!hurufKelas) {
      const mKlsOnly = line.match(/\b(?:KELAS|KLS)\b\s*[:=\-]\s*([A-Z])(?!\.)\b/i);
      if (mKlsOnly && !['I', 'V', 'X'].includes(mKlsOnly[1].toUpperCase())) {
        hurufKelas = mKlsOnly[1].toUpperCase();
      }
    }
  }

  const sheetStr = String(sheetName || '');
  const mSheetAngka = sheetStr.match(/^\s*(\d{1,2})/);
  const mSheetSmt = sheetStr.match(/(?:SMT|SEM|SEMST|SEMESTER)[\s\-_.:]*([IVX]{1,4}|\d{1,2})\b/i);
  if (mSheetAngka) {
    semester = parseInt(mSheetAngka[1], 10);
  } else if (mSheetSmt && !semester) {
    semester = parseSemesterToken(mSheetSmt[1]);
  }

  if (!semester) {
    const mSemNum = infoText.match(/\b(?:SEMESTER|SMT|SEM)\.?\s*[:=\-]?\s*(?:GANJIL|GENAP)?\s*(\d{1,2})\b/i);
    const mSemRoman = infoText.match(/\b(?:SEMESTER|SMT|SEM)\.?\s*[:=\-]?\s*(?:GANJIL|GENAP)?\s*([IVX]{1,4})\b/i);
    const mKlsSem = infoText.match(/\b(?:KELAS|KLS)\b\s*[:=\-]?\s*([IVX]{1,4}|\d{1,2})\b/i);
    if (mSemNum) semester = parseSemesterToken(mSemNum[1]);
    else if (mSemRoman) semester = parseSemesterToken(mSemRoman[1]);
    else if (mKlsSem) semester = parseSemesterToken(mKlsSem[1]);
  }

  return { infoText, hurufKelas, semester };
}

function buatNamaKelasSingleTabel(sheetName, kodeProdi, namaKelasManual, jumlahSheetTotal, infoBlok) {
  if (jumlahSheetTotal === 1 && namaKelasManual) {
    return namaKelasManual.toUpperCase();
  }

  const baseRaw = normalisasiTeks(sheetName).toUpperCase();
  const base = (
    !namaKelasManual &&
    infoBlok &&
    infoBlok.semester &&
    /^(?:SMT|SEM|SEMESTER|SHEET)\b/i.test(baseRaw)
  )
    ? `${infoBlok.semester}${infoBlok.hurufKelas || ''}`.trim()
    : baseRaw;

  if (!kodeProdi) return base;

  const kodeUpper = kodeProdi.toUpperCase();
  const reKode = new RegExp(`(^|[\\s\\-\\(\\)])${escapeRegex(kodeUpper)}([\\s\\-\\(\\)]|$)`);
  if (reKode.test(base)) return base;

  return `${base} ${kodeUpper}`.trim();
}

function buatNamaKelasMultiTabel(sheetName, kodeProdi, infoBlok, idxTabel, totalTabel) {
  const sheetUpper = normalisasiTeks(sheetName).toUpperCase();
  const mAngka = sheetUpper.match(/^(\d+)/);
  const angkaSem = mAngka ? mAngka[1] : (infoBlok.semester ? String(infoBlok.semester) : '');

  let huruf = infoBlok.hurufKelas || '';
  if (!huruf) {
    const mMultiHuruf = sheetUpper.match(/^\d+\s*([A-Z]{2,})$/);
    if (mMultiHuruf && mMultiHuruf[1][idxTabel]) {
      huruf = mMultiHuruf[1][idxTabel];
    } else if (totalTabel <= 26) {
      huruf = String.fromCharCode(65 + idxTabel);
    }
  }

  const dasar = angkaSem ? `${angkaSem}${huruf}` : `${sheetUpper}-${idxTabel + 1}`;
  if (!kodeProdi) return dasar.trim();

  const kodeUpper = kodeProdi.toUpperCase();
  const reKode = new RegExp(`(^|[\\s\\-\\(\\)])${escapeRegex(kodeUpper)}([\\s\\-\\(\\)]|$)`);
  return reKode.test(dasar) ? dasar.trim() : `${dasar} ${kodeUpper}`.trim();
}

function isSelHeaderNama(teksUpper) {
  return /^(N\s*A\s*M\s*A(\s+(MAHASISWA|MHS|LENGKAP|PESERTA))?|STUDENT\s*NAME)$/.test(teksUpper);
}

function isSelHeaderNim(teksUpper) {
  return /^(N\s*I\s*M|N\s*P\s*M|N\s*I\s*R\s*M|NO\.?\s*INDUK(\s*MAHASISWA)?|NOMOR\s*INDUK(\s*MAHASISWA)?|NO\.?\s*MHS|N\s*I\s*M\s*\/?\s*N\s*I\s*R\s*M)$/.test(teksUpper);
}

function isSelHeaderNo(teksUpper) {
  return /^(N\s*O\.?|NOMOR|NUMBER)$/.test(teksUpper);
}

function cekKandidatBarisHeader(row) {
  if (!Array.isArray(row) || row.length === 0) return null;

  let colNama = -1;
  let colNim = -1;
  let colNo = -1;

  for (let c = 0; c < row.length; c++) {
    const t = normalisasiTeks(row[c]).toUpperCase();
    if (!t) continue;
    if (colNama === -1 && isSelHeaderNama(t)) colNama = c;
    else if (colNim === -1 && isSelHeaderNim(t)) colNim = c;
    else if (colNo === -1 && isSelHeaderNo(t)) colNo = c;
  }

  if (colNama !== -1 && colNim !== -1 && colNama !== colNim && Math.abs(colNama - colNim) <= 8) {
    return {
      colNo: colNo !== -1 && colNo < Math.min(colNama, colNim) ? colNo : -1,
      colNama,
      colNim
    };
  }
  return null;
}

function hitungBatasKolomTabel(rows, headerRowIdx, colInfo, worksheet) {
  const headerRow = rows[headerRowIdx] || [];
  const subRow = rows[headerRowIdx + 1] || [];
  const merges = (worksheet && Array.isArray(worksheet['!merges'])) ? worksheet['!merges'] : [];

  const occupied = new Set();
  const maxScanCol = Math.max(headerRow.length, subRow.length, colInfo.colNama + 1, colInfo.colNim + 1);

  for (let c = 0; c < maxScanCol; c++) {
    if (normalisasiTeks(headerRow[c]) !== '') occupied.add(c);
    const subVal = normalisasiTeks(subRow[c]);
    if (subVal !== '' && !/^\d{6,15}$/.test(normalisasiNim(subVal))) {
      occupied.add(c);
    }
  }

  for (const m of merges) {
    if (!m || !m.s || !m.e) continue;
    if (m.s.r <= headerRowIdx + 1 && m.e.r >= headerRowIdx) {
      if (m.s.c <= Math.max(colInfo.colNama, colInfo.colNim) + 3) {
        for (let c = m.s.c; c <= m.e.c; c++) occupied.add(c);
      }
    }
  }

  const anchorLeft = colInfo.colNo !== -1 ? colInfo.colNo : Math.min(colInfo.colNama, colInfo.colNim);
  const anchorRight = Math.max(colInfo.colNama, colInfo.colNim);
  for (let c = anchorLeft; c <= anchorRight; c++) occupied.add(c);

  let colStart = anchorLeft;
  if (colInfo.colNo === -1 && colStart > 0 && occupied.has(colStart - 1)) {
    const labelKiri = normalisasiTeks(headerRow[colStart - 1]);
    if (labelKiri.length <= 5 && /^\d*\.?$/.test(labelKiri)) colStart = colStart - 1;
  }

  let colEnd = anchorRight;
  let emptyStreak = 0;
  for (let c = anchorRight + 1; c < maxScanCol + 2; c++) {
    if (occupied.has(c)) {
      colEnd = c;
      emptyStreak = 0;
    } else {
      emptyStreak++;
      if (emptyStreak >= 2) break;
    }
  }

  return { colStart, colEnd };
}

function isBarisMahasiswaValid(row, colNama, colNim) {
  if (!row) return false;
  const nimClean = normalisasiNim(row[colNim]);
  const namaClean = normalisasiTeks(row[colNama]);
  if (!/^\d{6,15}$/.test(nimClean)) return false;
  if (namaClean.length < 2 || !/[A-Za-z].*[A-Za-z]/.test(namaClean)) return false;

  const namaUpper = namaClean.toUpperCase();
  if (
    isSelHeaderNama(namaUpper) ||
    isSelHeaderNim(namaUpper) ||
    /^(KETUA\s*KELAS|WALI\s*KELAS|KAPRODI|DOSEN|PENGASUH|MATA\s*KULIAH|KETERANGAN|CATATAN|TOTAL|JUMLAH|NIM|NIRM)$/.test(namaUpper)
  ) {
    return false;
  }
  return true;
}

function deteksiBatasFooterTabel(row, header) {
  if (!row) return false;

  const kiriParts = [];
  for (let c = header.colStart; c <= Math.min(header.colNim, header.colEnd); c++) {
    const t = normalisasiTeks(row[c]);
    if (t) kiriParts.push(t);
  }
  const teksKiri = kiriParts.join(' ').toUpperCase();

  if (
    teksKiri &&
    /^(KETERANGAN\b|CATATAN\b|DIKUMPUL\s+DI|PALING\s+LAMBAT|KETUA\s+KELAS\b|WALI\s+KELAS\b|KAPRODI\b|KOORDINATOR\b|DOSEN\s+PENGAMPU\b|MENGETAHUI\b|FM\-POLNES\b|POLITEKNIK\s+NEGERI\s+SAMARINDA\b|JURUSAN\s+|PROGRAM\s+STUDI\s+|DAFTAR\s+HADIR\s+|TAHUN\s+AKADEMIK\b|TOTAL\b|JUMLAH\s+MAHASISWA\b|A\s*=\s*ALPA\b|I\s*=\s*IJ?IN\b|S\s*=\s*SAKIT\b|NIP\s*[:.])/.test(teksKiri)
  ) {
    return true;
  }

  const kananParts = [];
  for (let c = header.colNim + 1; c <= header.colEnd; c++) {
    const t = normalisasiTeks(row[c]);
    if (t) kananParts.push(t);
  }
  const teksKanan = kananParts.join(' ').toUpperCase();

  if (
    teksKanan &&
    /\b(KETUA\s+KELAS|WALI\s+KELAS|KAPRODI|MENGETAHUI|DIKUMPUL\s+DI|PALING\s+LAMBAT|NIP\s*[:.])\b/.test(teksKanan)
  ) {
    return true;
  }

  return false;
}

function deteksiSemuaHeaderTabel(rows, worksheet) {
  const kandidat = [];

  for (let r = 0; r < rows.length; r++) {
    const info = cekKandidatBarisHeader(rows[r]);
    if (!info) continue;
    const batas = hitungBatasKolomTabel(rows, r, info, worksheet);
    kandidat.push({
      rowIdx: r,
      colNo: info.colNo,
      colNama: info.colNama,
      colNim: info.colNim,
      colStart: batas.colStart,
      colEnd: batas.colEnd
    });
  }

  if (kandidat.length === 0) return [];

  let primary = null;
  let bestScore = -1;

  for (const h of kandidat) {
    let validCount = 0;
    const batasCek = Math.min(rows.length, h.rowIdx + 45);
    for (let r = h.rowIdx + 1; r < batasCek; r++) {
      if (deteksiBatasFooterTabel(rows[r], h)) break;
      if (isBarisMahasiswaValid(rows[r], h.colNama, h.colNim)) validCount++;
    }
    if (validCount === 0) continue;

    const score =
      validCount * 10 +
      (h.colNo !== -1 ? 15 : 0) +
      Math.max(0, 12 - h.colStart * 2) +
      Math.min(h.colEnd - h.colStart, 20);

    if (score > bestScore) {
      bestScore = score;
      primary = h;
    }
  }

  if (!primary) return [];

  const aligned = kandidat
    .filter(h => Math.abs(h.colNama - primary.colNama) <= 3 && Math.abs(h.colNim - primary.colNim) <= 3)
    .sort((a, b) => a.rowIdx - b.rowIdx);

  const hasil = [];
  for (const h of aligned) {
    if (hasil.length === 0) {
      hasil.push(h);
      continue;
    }
    const prev = hasil[hasil.length - 1];
    let adaMhsDiAntara = false;
    for (let r = prev.rowIdx + 1; r < h.rowIdx; r++) {
      if (isBarisMahasiswaValid(rows[r], prev.colNama, prev.colNim)) {
        adaMhsDiAntara = true;
        break;
      }
    }
    if (!adaMhsDiAntara) continue;
    hasil.push(h);
  }

  return hasil.filter((h, i) => {
    const endRow = i + 1 < hasil.length ? hasil[i + 1].rowIdx : rows.length;
    for (let r = h.rowIdx + 1; r < endRow; r++) {
      if (isBarisMahasiswaValid(rows[r], h.colNama, h.colNim)) return true;
    }
    return false;
  });
}

function bersihkanTeksTemplateKeterangan(teks) {
  return normalisasiTeks(teks)
    .replace(/\d*\s*\.?\s*mata\s*kuliah\s*:?.*$/i, '')
    .replace(/\bmateri\s*:?.*$/i, '')
    .replace(/\bpengasuh\s*:?.*$/i, '')
    .replace(/\bparaf\s*:?.*$/i, '')
    .replace(/\babsen\s*:?\s*a\s*=.*$/i, '')
    .replace(/[….]+/g, ' ')
    .replace(/_+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cekStatusNonAktifMahasiswa(row, header, worksheet, rowIdx) {
  if (!row) return null;

  const regexEksplisit = /\b(mengu?n?dur\w*(?:\s+diri)?|undur\s+diri|mund(?:ur|\.?)\s+diri|drop\s*out|resign|non[\s\-]*aktif|tidak\s*aktif|berhenti\s*(?:kuliah|studi)?|diberhentikan|meninggal(?:\s*dunia)?|wafat|almarhum(?:ah)?|pindah\s*(?:prodi|kelas|jurusan|kampus|universitas|kuliah)?|mutasi|cuti(?:\s*(?:akademik|kuliah|studi))?)\b/i;
  const regexSingkatanDalamKurung = /\(\s*(?:d\.?\s*o\.?|md|m\.d\.|na|alm\.?|almh\.?)\s*\)/i;
  const regexKolomStatus = /\b(d\.?\s*o\.?|md|m\.d\.|keluar|pindah|cuti|resign|non[\s\-]*aktif|tidak\s*aktif|berhenti|batal|gugur|almarhum(?:ah)?|alm\.?|almh\.?|wafat|meninggal|mutasi|diberhentikan)\b/i;

  const namaTeks = normalisasiTeks(row[header.colNama]);
  const mNama = namaTeks.match(regexEksplisit) || namaTeks.match(regexSingkatanDalamKurung);
  if (mNama) return mNama[0].trim();

  for (let c = header.colStart; c <= header.colEnd; c++) {
    if (c === header.colNo || c === header.colNama || c === header.colNim) continue;
    const raw = normalisasiTeks(row[c]);
    if (!raw) continue;
    if (/^(\d+(\.\d+)?|[AISHVX✓✔\-–—]+)$/i.test(raw)) continue;

    const bersih = bersihkanTeksTemplateKeterangan(raw);
    if (!bersih) continue;

    const mStatus = bersih.match(regexEksplisit) || bersih.match(regexKolomStatus);
    if (mStatus) {
      return bersih.length <= 40 ? bersih : mStatus[0].trim();
    }
  }

  if (worksheet && typeof XLSX !== 'undefined' && XLSX.utils && XLSX.utils.encode_cell) {
    try {
      const addrNama = XLSX.utils.encode_cell({ r: rowIdx, c: header.colNama });
      const cellNama = worksheet[addrNama];
      if (cellNama && cellNama.s && cellNama.s.font && cellNama.s.font.strike === true) {
        return 'Nama dicoret (strikethrough)';
      }
    } catch (_) {}
  }

  return null;
}

function ekstrakMahasiswaDariBlokTabel(rows, header, endRowExclusive, worksheet, namaKelas, programStudi) {
  const mahasiswa = [];
  const dilewatiNonAktif = [];
  const seenNimDalamKelas = new Set();
  let emptyStreak = 0;

  const colNoCheck = header.colNo !== -1 ? header.colNo : (header.colStart < header.colNama ? header.colStart : -1);

  for (let r = header.rowIdx + 1; r < endRowExclusive; r++) {
    const row = rows[r] || [];

    if (r === header.rowIdx + 1) {
      const teksNamaSub = normalisasiTeks(row[header.colNama]);
      const teksNimSub = normalisasiTeks(row[header.colNim]);
      if (!teksNamaSub && !teksNimSub) continue;
    }

    if (deteksiBatasFooterTabel(row, header)) break;

    const noVal = colNoCheck !== -1 ? normalisasiTeks(row[colNoCheck]) : '';
    const namaVal = normalisasiTeks(row[header.colNama]);
    const nimVal = normalisasiTeks(row[header.colNim]);

    if (!noVal && !namaVal && !nimVal) {
      if (mahasiswa.length > 0 || dilewatiNonAktif.length > 0) {
        emptyStreak++;
        if (emptyStreak >= 3) break;
      }
      continue;
    } else {
      emptyStreak = 0;
    }

    if (!isBarisMahasiswaValid(row, header.colNama, header.colNim)) continue;

    const nimClean = normalisasiNim(row[header.colNim]);
    const namaClean = namaVal.toUpperCase();

    if (seenNimDalamKelas.has(nimClean)) continue;
    seenNimDalamKelas.add(nimClean);

    const alasanNonAktif = cekStatusNonAktifMahasiswa(row, header, worksheet, r);
    if (alasanNonAktif) {
      dilewatiNonAktif.push({
        kelas: namaKelas,
        nim: nimClean,
        nama: namaClean,
        alasan: alasanNonAktif
      });
      continue;
    }

    mahasiswa.push({
      nim: nimClean,
      nama: namaClean,
      nama_kelas: namaKelas,
      program_studi: programStudi
    });
  }

  return { mahasiswa, dilewatiNonAktif };
}

/* ============================================================================
 * VALIDASI KELAYAKAN UPLOAD KELAS (ANTI-REUPLOAD & CEK >=80% NIM)
 * ============================================================================ */

function splitDaftarKelas(namaKelasStr) {
  return String(namaKelasStr || '')
    .split(',')
    .map(s => s.trim().toUpperCase())
    .filter(Boolean);
}

async function validasiKelayakanUploadKelas(namaKelasUpper, daftarNim) {
  const { data: antreanKelas, error: errAntrean } = await window.supabaseClient
    .from('antrean_mahasiswa')
    .select('id, nama_kelas, nim')
    .ilike('nama_kelas', namaKelasUpper);

  if (!errAntrean && antreanKelas && antreanKelas.length > 0) {
    return {
      boleh: false,
      pesan: `[DITOLAK] Kelas "${namaKelasUpper}" masih berada di dalam daftar antrean (${antreanKelas.length} mahasiswa) dan belum dikunci/diproses!`
    };
  }

  if (daftarNim.length > 0) {
    const { data: antreanNim } = await window.supabaseClient
      .from('antrean_mahasiswa')
      .select('nim, nama_kelas')
      .in('nim', daftarNim);

    if (antreanNim && antreanNim.length > 0) {
      return {
        boleh: false,
        pesan: `[DITOLAK] Sebanyak ${antreanNim.length} mahasiswa di kelas ini (contoh NIM: ${antreanNim[0].nim}) masih berada di antrean kelas "${antreanNim[0].nama_kelas}"!`
      };
    }
  }

  const { data: semuaJadwal, error: errJadwal } = await window.supabaseClient
  .from('jadwal_log')
  .select('id, jenis_tes, tanggal, sesi, nama_kelas, status')
  .order('id', { ascending: false });

  if (errJadwal) throw errJadwal;

  const jadwalCocokNama = (semuaJadwal || []).filter(j =>
    splitDaftarKelas(j.nama_kelas).includes(namaKelasUpper)
  );

  let jadwalCocokNim = [];
  if (daftarNim.length > 0) {
    const { data: pesertaExisting } = await window.supabaseClient
      .from('peserta_ujian')
      .select('jadwal_id, nim')
      .in('nim', daftarNim);

    if (pesertaExisting && pesertaExisting.length > 0) {
      const hitPerJadwal = new Map();
      pesertaExisting.forEach(p => {
        if (!p.jadwal_id) return;
        if (!hitPerJadwal.has(p.jadwal_id)) hitPerJadwal.set(p.jadwal_id, new Set());
        hitPerJadwal.get(p.jadwal_id).add(String(p.nim));
      });

      const ambangNim = Math.max(1, Math.ceil(daftarNim.length * 0.8));
      const matchedIds = [];
      hitPerJadwal.forEach((nimSet, jId) => {
        if (nimSet.size >= ambangNim) matchedIds.push(jId);
      });

      if (matchedIds.length > 0) {
        jadwalCocokNim = (semuaJadwal || []).filter(j => matchedIds.includes(j.id));
      }
    }
  }

  const mapJadwal = new Map();
  [...jadwalCocokNama, ...jadwalCocokNim].forEach(j => {
    if (j && j.id) mapJadwal.set(j.id, j);
  });
  const semuaJadwalTerkait = Array.from(mapJadwal.values()).sort((a, b) => b.id - a.id);

  if (semuaJadwalTerkait.length === 0) {
    return { boleh: true };
  }

  const jadwalTerakhir = semuaJadwalTerkait[0];
  const jenisTesTerakhir = String(jadwalTerakhir.jenis_tes || '').toUpperCase();
  const statusJadwal = String(jadwalTerakhir.status || '').toUpperCase();

  const kandidatTabelRekapan = ['rekapan_mahasiswa', 'hasil_test', 'nilai_mahasiswa'];
  let ditemukanDiRekapan = false;
  let jumlahSudahMasukRekapan = 0;

  for (const namaTabel of kandidatTabelRekapan) {
    try {
      const { data: rowsRekapan, error: errRek } = await window.supabaseClient
        .from(namaTabel)
        .select('*')
        .in('nim', daftarNim);

      if (!errRek && Array.isArray(rowsRekapan) && rowsRekapan.length > 0) {
        const terisiSkor = rowsRekapan.filter(r => {
          if (jenisTesTerakhir.includes('SSPECT')) {
            return (
              (r.skor_sspect !== null && r.skor_sspect !== undefined && r.skor_sspect !== '') ||
              (r.sspect !== null && r.sspect !== undefined && r.sspect !== '') ||
              (r.total_score !== null && r.total_score !== undefined && r.total_score !== '')
            );
          }
          return (
            (r.skor_toefl !== null && r.skor_toefl !== undefined && r.skor_toefl !== '') ||
            (r.toefl !== null && r.toefl !== undefined && r.toefl !== '') ||
            (r.skor_latihan !== null && r.skor_latihan !== undefined && r.skor_latihan !== '') ||
            (r.total_score !== null && r.total_score !== undefined && r.total_score !== '')
          );
        });

        if (terisiSkor.length > 0) {
          ditemukanDiRekapan = true;
          jumlahSudahMasukRekapan = terisiSkor.length;
          break;
        }
      }
    } catch (_) {}
  }

  const ambangMinimal = Math.max(1, Math.ceil(daftarNim.length * 0.5));

  if (!ditemukanDiRekapan || jumlahSudahMasukRekapan < ambangMinimal) {
    return {
      boleh: false,
      pesan:
        `[DITOLAK] Kelas "${jadwalTerakhir.nama_kelas}" sudah dijadwalkan pada ${jadwalTerakhir.tanggal} (${jadwalTerakhir.sesi} - ${jadwalTerakhir.jenis_tes}, status: ${statusJadwal}) dan BELUM masuk ke Rekapan!\n\n` +
        `Selesaikan pencocokan hasil test (${jadwalTerakhir.jenis_tes}) hingga data masuk ke Rekapan terlebih dahulu sebelum mengunggah ulang kelas ini.`
    };
  }

  return { boleh: true };
}

function potongArrayChunk(arr, ukuranChunk = SUPABASE_IN_CHUNK_SIZE) {
  const chunks = [];
  for (let i = 0; i < arr.length; i += ukuranChunk) {
    chunks.push(arr.slice(i, i + ukuranChunk));
  }
  return chunks;
}

/**
 * Validasi batch cepat untuk file besar (mis. 48 kelas / 1.332 mhs sekaligus)
 * dengan aturan identik terhadap validasiKelayakanUploadKelas().
 */
async function validasiKelayakanUploadKelasBatch(hasilKelasList) {
  const kelasBerhasil = [];
  const kelasDitolak = [];

  if (!Array.isArray(hasilKelasList) || hasilKelasList.length === 0) {
    return { kelasBerhasil, kelasDitolak };
  }

  // Prefetch antrean & jadwal_log sekali (pakai pagination > 1.000 baris)
  const [semuaAntrean, semuaJadwal] = await Promise.all([
    fetchSemuaBarisSupabase('antrean_mahasiswa', 'id, nama_kelas, nim', 'id', true),
    fetchSemuaBarisSupabase('jadwal_log', 'id, jenis_tes, tanggal, sesi, nama_kelas, status', 'id', false)
  ]);

  const antreanByKelas = new Map();
  const antreanByNim = new Map();
  for (const row of (semuaAntrean || [])) {
    const kUp = String(row.nama_kelas || '').trim().toUpperCase();
    const nStr = String(row.nim || '').trim();
    if (kUp) {
      if (!antreanByKelas.has(kUp)) antreanByKelas.set(kUp, []);
      antreanByKelas.get(kUp).push(row);
    }
    if (nStr && !antreanByNim.has(nStr)) {
      antreanByNim.set(nStr, kUp);
    }
  }

  const jadwalById = new Map();
  const jadwalByKelasToken = new Map();
  for (const j of (semuaJadwal || [])) {
    if (j && j.id) jadwalById.set(j.id, j);
    const tokens = splitDaftarKelas(j.nama_kelas);
    for (const tok of tokens) {
      if (!jadwalByKelasToken.has(tok)) jadwalByKelasToken.set(tok, []);
      jadwalByKelasToken.get(tok).push(j);
    }
  }

  // Prefetch peserta_ujian per chunk 200 NIM untuk deteksi >=80% NIM sudah terjadwal
  const semuaNimUnik = [...new Set(
    hasilKelasList.flatMap(k => k.mahasiswa.map(m => String(m.nim || '').trim())).filter(Boolean)
  )];
  const pesertaByNim = new Map();

  for (const chunk of potongArrayChunk(semuaNimUnik)) {
    try {
      const { data: pesertaChunk, error: errPeserta } = await window.supabaseClient
        .from('peserta_ujian')
        .select('jadwal_id, nim')
        .in('nim', chunk);
      if (!errPeserta && Array.isArray(pesertaChunk)) {
        for (const p of pesertaChunk) {
          const nStr = String(p.nim || '').trim();
          if (!nStr || !p.jadwal_id) continue;
          if (!pesertaByNim.has(nStr)) pesertaByNim.set(nStr, []);
          pesertaByNim.get(nStr).push(p.jadwal_id);
        }
      }
    } catch (_) {}
  }

  // Kumpulkan kelas yang beririsan dengan jadwal_log agar tabel rekapan hanya dicek jika perlu
  const kelasPerluCekRekapan = [];

  for (const kls of hasilKelasList) {
    const namaKelasUpper = kls.nama_kelas.toUpperCase();
    const daftarNim = kls.mahasiswa.map(m => String(m.nim || '').trim()).filter(Boolean);

    const antreanKelas = antreanByKelas.get(namaKelasUpper);
    if (antreanKelas && antreanKelas.length > 0) {
      kelasDitolak.push(`• ${kls.nama_kelas}: Kelas "${namaKelasUpper}" masih berada di dalam daftar antrean (${antreanKelas.length} mahasiswa) dan belum dikunci/diproses!`);
      continue;
    }

    const nimBentrok = daftarNim.filter(n => antreanByNim.has(n));
    if (nimBentrok.length > 0) {
      const contohNim = nimBentrok[0];
      kelasDitolak.push(`• ${kls.nama_kelas}: Sebanyak ${nimBentrok.length} mahasiswa di kelas ini (contoh NIM: ${contohNim}) masih berada di antrean kelas "${antreanByNim.get(contohNim)}"!`);
      continue;
    }

    const jadwalCocokNama = jadwalByKelasToken.get(namaKelasUpper) || [];
    const hitPerJadwal = new Map();
    for (const n of daftarNim) {
      const jIds = pesertaByNim.get(n);
      if (!jIds) continue;
      for (const jId of jIds) {
        if (!hitPerJadwal.has(jId)) hitPerJadwal.set(jId, new Set());
        hitPerJadwal.get(jId).add(n);
      }
    }

    const ambangNim = Math.max(1, Math.ceil(daftarNim.length * 0.8));
    const jadwalCocokNim = [];
    hitPerJadwal.forEach((nimSet, jId) => {
      if (nimSet.size >= ambangNim && jadwalById.has(jId)) {
        jadwalCocokNim.push(jadwalById.get(jId));
      }
    });

    const mapJadwal = new Map();
    [...jadwalCocokNama, ...jadwalCocokNim].forEach(j => {
      if (j && j.id) mapJadwal.set(j.id, j);
    });
    const semuaJadwalTerkait = Array.from(mapJadwal.values()).sort((a, b) => b.id - a.id);

    if (semuaJadwalTerkait.length === 0) {
      kelasBerhasil.push(kls);
    } else {
      kelasPerluCekRekapan.push({ kls, daftarNim, jadwalTerakhir: semuaJadwalTerkait[0] });
    }
  }

  // Cek rekapan hanya untuk kelas yang memang pernah masuk jadwal_log
  const kandidatTabelRekapan = ['rekapan_mahasiswa', 'hasil_test', 'nilai_mahasiswa'];
  for (const item of kelasPerluCekRekapan) {
    const { kls, daftarNim, jadwalTerakhir } = item;
    const jenisTesTerakhir = String(jadwalTerakhir.jenis_tes || '').toUpperCase();
    const statusJadwal = String(jadwalTerakhir.status || '').toUpperCase();

    let ditemukanDiRekapan = false;
    let jumlahSudahMasukRekapan = 0;

    for (const namaTabel of kandidatTabelRekapan) {
      try {
        const { data: rowsRekapan, error: errRek } = await window.supabaseClient
          .from(namaTabel)
          .select('*')
          .in('nim', daftarNim);

        if (!errRek && Array.isArray(rowsRekapan) && rowsRekapan.length > 0) {
          const terisiSkor = rowsRekapan.filter(r => {
            if (jenisTesTerakhir.includes('SSPECT')) {
              return (
                (r.skor_sspect !== null && r.skor_sspect !== undefined && r.skor_sspect !== '') ||
                (r.sspect !== null && r.sspect !== undefined && r.sspect !== '') ||
                (r.total_score !== null && r.total_score !== undefined && r.total_score !== '')
              );
            }
            return (
              (r.skor_toefl !== null && r.skor_toefl !== undefined && r.skor_toefl !== '') ||
              (r.toefl !== null && r.toefl !== undefined && r.toefl !== '') ||
              (r.skor_latihan !== null && r.skor_latihan !== undefined && r.skor_latihan !== '') ||
              (r.total_score !== null && r.total_score !== undefined && r.total_score !== '')
            );
          });

          if (terisiSkor.length > 0) {
            ditemukanDiRekapan = true;
            jumlahSudahMasukRekapan = terisiSkor.length;
            break;
          }
        }
      } catch (_) {}
    }

    const ambangMinimal = Math.max(1, Math.ceil(daftarNim.length * 0.5));
    if (!ditemukanDiRekapan || jumlahSudahMasukRekapan < ambangMinimal) {
      kelasDitolak.push(
        `• ${kls.nama_kelas}: Kelas "${jadwalTerakhir.nama_kelas}" sudah dijadwalkan pada ${jadwalTerakhir.tanggal} (${jadwalTerakhir.sesi} - ${jadwalTerakhir.jenis_tes}, status: ${statusJadwal}) dan BELUM masuk ke Rekapan!`
      );
    } else {
      kelasBerhasil.push(kls);
    }
  }

  return { kelasBerhasil, kelasDitolak };
}

/* ============================================================================
 * UPLOAD EXCEL UNIVERSAL (SINGLE-TABEL, MULTI-SHEET, MULTI-TABEL, MULTI-PRODI)
 * ============================================================================ */

async function handleExcelUpload(e) {
  const file = e.target.files[0];
  if (!file) return;

  const namaKelasInputEl = document.getElementById('namaKelasInput');
  const namaKelasManual = namaKelasInputEl ? namaKelasInputEl.value.trim() : '';
  const selectProdi = document.getElementById('selectProdi');
  const prodiDropdownVal = selectProdi ? selectProdi.value : '';

  const fileNameText = document.getElementById('fileNameText');
  if (fileNameText) {
    fileNameText.innerText = file.name;
    fileNameText.classList.add('text-polnes-main', 'font-bold');
  }

  const resetInputForm = () => {
    e.target.value = '';
    if (fileNameText) {
      fileNameText.innerText = 'Klik untuk Pilih File Excel...';
      fileNameText.classList.remove('text-polnes-main', 'font-bold');
    }
  };

  const reader = new FileReader();
  reader.onload = async (event) => {
    try {
      const data = new Uint8Array(event.target.result);
      const workbook = XLSX.read(data, { type: 'array' });

      const fileClean = String(file.name || '').replace(/\.[^.]+$/, '');
      const jumlahSheetTotal = workbook.SheetNames.length;
      const adaSheetSpesifik = workbook.SheetNames.some(nama => !isNamaSheetGenerik(nama));
      const jenjangFile = deteksiJenjangDariTeks(file.name, workbook.SheetNames.slice(0, 5).join(' '));

      // Indikasi file gabungan: pindai apakah di dalam workbook terdapat >= 2 Program Studi berbeda
      const sheetRowsCache = new Map();
      let adaSheetAbsensiUtama = false;

      if (fileNameText) {
        fileNameText.innerText = `Membaca ${jumlahSheetTotal} sheet dari ${file.name}...`;
      }

      for (const sheetName of workbook.SheetNames) {
        if (adaSheetSpesifik && isNamaSheetGenerik(sheetName)) continue;
        const wsTmp = workbook.Sheets[sheetName];
        if (!wsTmp) continue;
        const rowsTmp = bacaRowsSheetTerbatas(wsTmp);
        sheetRowsCache.set(sheetName, rowsTmp);
        if (rowsTmp && rowsTmp.length > 0 && !isSheetNonAbsensi(rowsTmp)) {
          adaSheetAbsensiUtama = true;
        }
      }

      // Deteksi daftar prodi berbeda yang tertera langsung di header setiap sheet absensi
      const prodiHeaderUnikSet = new Set();
      for (const sheetName of workbook.SheetNames) {
        if (adaSheetSpesifik && isNamaSheetGenerik(sheetName)) continue;
        const rowsTmp = sheetRowsCache.get(sheetName);
        if (!rowsTmp || rowsTmp.length === 0) continue;
        if (adaSheetAbsensiUtama && isSheetNonAbsensi(rowsTmp)) continue;
        const detHead = deteksiProdiDariBlok(rowsTmp, 0, Math.min(rowsTmp.length, 25), '', fileClean, jenjangFile, null);
        if (detHead && detHead.namaProdi) {
          prodiHeaderUnikSet.add(detHead.namaProdi);
        }
      }

      let pakaiManualOverride = Boolean(prodiDropdownVal && !prodiDropdownVal.startsWith('__MULTI__'));
      let deteksiManual = null;
      if (pakaiManualOverride) {
        deteksiManual = deteksiProdiOtomatis(workbook, file.name, prodiDropdownVal);
        if (prodiHeaderUnikSet.size >= 2) {
          const daftarProdiDitemukan = [...prodiHeaderUnikSet].join('\n• ');
          const pilihOtomatisPerSheet = confirm(
            `File "${file.name}" terdeteksi berisi ${prodiHeaderUnikSet.size} Program Studi berbeda:\n• ${daftarProdiDitemukan}\n\n` +
            `• Klik OK untuk membaca & menyimpan tiap kelas sesuai Program Studi asli di masing-masing sheet.\n` +
            `• Klik Batal untuk memaksa semua kelas mengikuti pilihan manual "${prodiDropdownVal}".`
          );
          if (pilihOtomatisPerSheet) {
            pakaiManualOverride = false;
          }
        }
      }

      // Fallback tingkat workbook (hanya dipakai jika sebuah sheet tidak mencantumkan prodi di header maupun nama sheet)
      const fallbackWorkbookProdi = pakaiManualOverride
        ? deteksiManual
        : deteksiProdiOtomatis(workbook, file.name, '');

      const hasilKelasList = [];
      const semuaNonAktif = [];
      const sheetDiabaikan = [];
      const sheetTanpaProdi = [];
      const blokCatatanDiabaikan = [];

      for (const sheetName of workbook.SheetNames) {
        // Jika workbook punya sheet bernama spesifik (mis. KP-SEMST-7), abaikan Sheet1/Sheet2 generik
        if (adaSheetSpesifik && isNamaSheetGenerik(sheetName)) {
          sheetDiabaikan.push(`${sheetName} (nama sheet generik)`);
          continue;
        }

        const ws = workbook.Sheets[sheetName];
        if (!ws) {
          sheetDiabaikan.push(sheetName);
          continue;
        }

        const rows = sheetRowsCache.has(sheetName)
          ? sheetRowsCache.get(sheetName)
          : bacaRowsSheetTerbatas(ws);
        if (!rows || rows.length === 0) {
          sheetDiabaikan.push(sheetName);
          continue;
        }

        // Abaikan sheet non-absensi (mis. daftar serah terima sertifikat OMARU) jika ada sheet daftar hadir
        if (adaSheetAbsensiUtama && isSheetNonAbsensi(rows)) {
          sheetDiabaikan.push(`${sheetName} (bukan daftar hadir / serah terima sertifikat)`);
          continue;
        }

        const headers = deteksiSemuaHeaderTabel(rows, ws);
        if (headers.length === 0) {
          sheetDiabaikan.push(sheetName);
          continue;
        }

        const isMultiTabel = headers.length > 1;
        const blokDalamSheet = [];

        for (let idx = 0; idx < headers.length; idx++) {
          const h = headers[idx];
          const prevBoundary = idx === 0 ? 0 : headers[idx - 1].rowIdx + 1;
          const endRowExclusive = idx < headers.length - 1 ? headers[idx + 1].rowIdx : rows.length;

          const deteksiProdiBlok = pakaiManualOverride
            ? deteksiManual
            : deteksiProdiDariBlok(
                rows,
                prevBoundary,
                h.rowIdx,
                sheetName,
                fileClean,
                jenjangFile,
                fallbackWorkbookProdi
              );

          if (!deteksiProdiBlok || !deteksiProdiBlok.namaProdi) {
            sheetTanpaProdi.push(sheetName);
            continue;
          }

          const programStudiBlok = deteksiProdiBlok.namaProdi;
          const kodeProdiBlok = deteksiProdiBlok.kode || '';

          const infoBlok = ekstrakInfoJudulBlok(rows, prevBoundary, h.rowIdx, sheetName);
          const namaKelas = isMultiTabel
            ? buatNamaKelasMultiTabel(sheetName, kodeProdiBlok, infoBlok, idx, headers.length)
            : buatNamaKelasSingleTabel(sheetName, kodeProdiBlok, namaKelasManual, jumlahSheetTotal, infoBlok);

          const { mahasiswa, dilewatiNonAktif } = ekstrakMahasiswaDariBlokTabel(
            rows,
            h,
            endRowExclusive,
            ws,
            namaKelas,
            programStudiBlok
          );

          if (dilewatiNonAktif.length > 0) semuaNonAktif.push(...dilewatiNonAktif);

          if (mahasiswa.length > 0) {
            blokDalamSheet.push({
              nama_kelas: namaKelas,
              program_studi: programStudiBlok,
              kode_prodi: kodeProdiBlok,
              sheet: sheetName,
              mode: isMultiTabel ? 'MULTI_TABEL' : 'SINGLE_TABEL',
              semester: infoBlok.semester,
              mahasiswa
            });
          }
        }

        // Abaikan blok catatan kecil dosen (< 13 mhs) jika sheet memiliki tabel utama (>= 13 mhs)
        const adaTabelUtamaDiSheet = blokDalamSheet.some(b => b.mahasiswa.length >= MIN_MAHASISWA_TABEL_UTAMA);
        const blokDipakai = adaTabelUtamaDiSheet
          ? blokDalamSheet.filter(b => b.mahasiswa.length >= MIN_MAHASISWA_TABEL_UTAMA)
          : blokDalamSheet;

        if (adaTabelUtamaDiSheet) {
          blokDalamSheet
            .filter(b => b.mahasiswa.length < MIN_MAHASISWA_TABEL_UTAMA)
            .forEach(b => blokCatatanDiabaikan.push(`${b.nama_kelas} (${b.mahasiswa.length} mhs)`));
        }

        if (blokDipakai.length === 0) {
          if (!sheetTanpaProdi.includes(sheetName)) sheetDiabaikan.push(sheetName);
          continue;
        }

        hasilKelasList.push(...blokDipakai);
      }

      if (hasilKelasList.length === 0) {
        if (sheetTanpaProdi.length > 0) {
          alert("Program Studi tidak terdeteksi otomatis. Harap pilih 'Program Studi' terlebih dahulu sebelum memilih file Excel!");
        } else {
          alert("Tidak ada data mahasiswa valid di dalam tabel Excel ini. Pastikan tabel memiliki header 'NAMA MAHASISWA' dan 'NIM'.");
        }
        resetInputForm();
        return;
      }

      // Sinkronkan tampilan dropdown jika file berisi 1 prodi (atau tandai info multi-prodi sementara)
      const prodiTerdeteksiUnik = [...new Set(hasilKelasList.map(k => k.program_studi))];
      if (!pakaiManualOverride) {
        if (prodiTerdeteksiUnik.length === 1) {
          const entrySingle = cariEntryProdiDariTeks(prodiTerdeteksiUnik[0]);
          sinkronkanDropdownProdi({
            kode: hasilKelasList[0].kode_prodi || (entrySingle ? entrySingle.kode : ''),
            namaProdi: prodiTerdeteksiUnik[0],
            entry: entrySingle
          });
        } else if (selectProdi) {
          bersihkanOpsiMultiProdiDropdown();
          const optMulti = document.createElement('option');
          optMulti.value = `__MULTI__${prodiTerdeteksiUnik.length}`;
          optMulti.dataset.multiProdi = 'true';
          optMulti.textContent = `MULTI-PRODI OTOMATIS (${prodiTerdeteksiUnik.length} Program Studi)`;
          const placeholderOpt = selectProdi.options[0];
          const refNode = (placeholderOpt && placeholderOpt.parentNode === selectProdi)
            ? placeholderOpt.nextElementSibling
            : selectProdi.firstElementChild;
          if (refNode && refNode.parentNode === selectProdi) {
            selectProdi.insertBefore(optMulti, refNode);
          } else {
            selectProdi.appendChild(optMulti);
          }
          selectProdi.value = optMulti.value;
        }
      }

      const petaNimKelas = new Map();
      const duplikatLintasKelas = [];
      for (const kls of hasilKelasList) {
        for (const m of kls.mahasiswa) {
          if (petaNimKelas.has(m.nim) && petaNimKelas.get(m.nim) !== kls.nama_kelas) {
            duplikatLintasKelas.push(`${m.nama} (${m.nim}): ${petaNimKelas.get(m.nim)} & ${kls.nama_kelas}`);
          } else {
            petaNimKelas.set(m.nim, kls.nama_kelas);
          }
        }
      }

      if (fileNameText) {
        fileNameText.innerText = `Memvalidasi ${hasilKelasList.length} kelas...`;
      }

      const { kelasBerhasil, kelasDitolak } = await validasiKelayakanUploadKelasBatch(hasilKelasList);

      const payloadTotal = [];
      for (const kls of kelasBerhasil) {
        for (const m of kls.mahasiswa) {
          payloadTotal.push({
            nim: m.nim,
            nama: m.nama,
            nama_kelas: m.nama_kelas,
            program_studi: m.program_studi
          });
        }
      }

      if (payloadTotal.length === 0) {
        alert("Tidak ada kelas yang dapat diunggah ke antrean:\n\n" + kelasDitolak.join('\n'));
        bersihkanOpsiMultiProdiDropdown();
        resetInputForm();
        return;
      }

      // Insert per batch (250 baris/request) agar aman untuk file besar seperti Jurusan TI ALL (1.332 mhs)
      let tersimpanCount = 0;
      const chunksInsert = potongArrayChunk(payloadTotal, SUPABASE_INSERT_BATCH_SIZE);
      for (let i = 0; i < chunksInsert.length; i++) {
        if (fileNameText) {
          fileNameText.innerText = `Menyimpan batch ${i + 1}/${chunksInsert.length} (${tersimpanCount}/${payloadTotal.length} mhs)...`;
        }
        const { error } = await window.supabaseClient
          .from('antrean_mahasiswa')
          .insert(chunksInsert[i]);

        if (error) {
          throw new Error(
            `Batch ${i + 1}/${chunksInsert.length} gagal disimpan (${tersimpanCount} dari ${payloadTotal.length} mahasiswa sudah masuk sebelumnya). Detail: ${error.message}`
          );
        }
        tersimpanCount += chunksInsert[i].length;
      }

      // Kelompokkan ringkasan per Program Studi agar tetap rapi untuk file multi-prodi
      const grupProdi = new Map();
      for (const k of kelasBerhasil) {
        if (!grupProdi.has(k.program_studi)) grupProdi.set(k.program_studi, []);
        grupProdi.get(k.program_studi).push(k);
      }

      const barisRingkasan = [
        `Berhasil mengunggah ${payloadTotal.length} mahasiswa aktif dari ${kelasBerhasil.length} kelas (${grupProdi.size} Program Studi).`
      ];

      grupProdi.forEach((daftarKelas, namaProdi) => {
        const totalMhsProdi = daftarKelas.reduce((acc, k) => acc + k.mahasiswa.length, 0);
        barisRingkasan.push('', `[${namaProdi}] — ${daftarKelas.length} kelas, ${totalMhsProdi} mhs`);
        if (kelasBerhasil.length <= 15) {
          daftarKelas.forEach(k => barisRingkasan.push(`• ${k.nama_kelas}: ${k.mahasiswa.length} mhs`));
        } else {
          barisRingkasan.push(daftarKelas.map(k => `${k.nama_kelas} (${k.mahasiswa.length})`).join(', '));
        }
      });

      const kelasLebih30 = kelasBerhasil.filter(k => k.mahasiswa.length > 30);
      if (kelasLebih30.length > 0) {
        barisRingkasan.push(
          '',
          `Catatan kapasitas lab (maks. 30 mhs/sesi): ${kelasLebih30.map(k => `${k.nama_kelas} (${k.mahasiswa.length} mhs)`).join(', ')} — silakan sesuaikan centang/pecah saat mengunci sesi.`
        );
      }

      if (sheetTanpaProdi.length > 0) {
        barisRingkasan.push('', `Sheet dilewati (prodi tidak terdeteksi): ${[...new Set(sheetTanpaProdi)].join(', ')}`);
      }

      if (sheetDiabaikan.length > 0) {
        barisRingkasan.push('', `Sheet diabaikan (kosong / generik / layout tidak sesuai): ${sheetDiabaikan.join(', ')}`);
      }

      if (blokCatatanDiabaikan.length > 0) {
        barisRingkasan.push('', `Blok catatan kecil diabaikan: ${blokCatatanDiabaikan.join(', ')}`);
      }

      if (semuaNonAktif.length > 0) {
        barisRingkasan.push('', `Dilewati otomatis (status non-aktif: ${semuaNonAktif.length} mhs):`);
        semuaNonAktif.slice(0, 15).forEach(x => {
          barisRingkasan.push(`• ${x.kelas} - ${x.nama} (${x.nim}): ${x.alasan}`);
        });
        if (semuaNonAktif.length > 15) {
          barisRingkasan.push(`• ... dan ${semuaNonAktif.length - 15} mahasiswa lainnya.`);
        }
      }

      if (duplikatLintasKelas.length > 0) {
        barisRingkasan.push('', `Catatan NIM terdaftar di >1 kelas (${duplikatLintasKelas.length}):`);
        duplikatLintasKelas.slice(0, 10).forEach(d => barisRingkasan.push(`• ${d}`));
      }

      if (kelasDitolak.length > 0) {
        barisRingkasan.push('', `Kelas dilewati/ditolak validasi (${kelasDitolak.length}):`, ...kelasDitolak);
      }

      alert(barisRingkasan.join('\n'));

      if (namaKelasInputEl) namaKelasInputEl.value = '';
      bersihkanOpsiMultiProdiDropdown();
      if (selectProdi) selectProdi.value = '';
      resetInputForm();

      selectedKelasFilter = '';
      await loadAntreanDariSupabase();
    } catch (err) {
      console.error("Gagal membaca atau mengunggah file Excel:", err);
      alert("Gagal membaca atau mengunggah file Excel: " + err.message);
      bersihkanOpsiMultiProdiDropdown();
      if (selectProdi && selectProdi.value && selectProdi.value.startsWith('__MULTI__')) {
        selectProdi.value = '';
      }
      resetInputForm();
    }
  };
  reader.readAsArrayBuffer(file);
}

/* ============================================================================
 * LIST ANTREAN KELAS & PANEL DETAIL MAHASISWA (SERAGAM SEPERTI UPW & TRKBG)
 * ============================================================================ */

function getTabelAntreanTbody() {
  return (
    document.getElementById('tabelAntreanMhsBody') ||
    document.getElementById('tabelDetailMhsBody') ||
    document.getElementById('tabelDetailKelasBody')
  );
}

function cariPanelDetailKelas() {
  const kandidatId = [
    'detailKelasPanel',
    'panelDetailKelas',
    'detailKelasContainer',
    'modalDetailKelas',
    'detailKelasModal'
  ];
  for (const id of kandidatId) {
    const el = document.getElementById(id);
    if (el) return el;
  }

  const tbody = getTabelAntreanTbody();
  const listContainer = document.getElementById('filterKelasContainer');
  if (tbody) {
    let cur = tbody.parentElement;
    while (cur && cur !== document.body) {
      if (
        cur.id !== 'pdfPreviewModal' &&
        cur.id !== 'profileDropdownMenu' &&
        (!listContainer || !cur.contains(listContainer)) &&
        cur.classList &&
        cur.classList.contains('hidden')
      ) {
        return cur;
      }
      cur = cur.parentElement;
    }
  }
  return null;
}

function tampilkanPanelDetailKelas() {
  const panel = cariPanelDetailKelas() || activeDetailPanelEl;
  if (panel) {
    panel.classList.remove('hidden');
    activeDetailPanelEl = panel;
    return panel;
  }
  return null;
}

function sembunyikanPanelDetailKelas() {
  const panel = activeDetailPanelEl || cariPanelDetailKelas();
  const listContainer = document.getElementById('filterKelasContainer');
  if (panel && (!listContainer || !panel.contains(listContainer))) {
    panel.classList.add('hidden');
  }
}

async function loadAntreanDariSupabase() {
  try {
    const data = await fetchSemuaBarisSupabase('antrean_mahasiswa', '*', 'id', true);
    uploadedMahasiswaList = data || [];
    const kelasSet = [...new Set(uploadedMahasiswaList.map(m => m.nama_kelas))];

    if (kelasSet.length === 0) {
      selectedKelasFilter = '';
      sembunyikanPanelDetailKelas();
    } else if (selectedKelasFilter && !kelasSet.includes(selectedKelasFilter)) {
      selectedKelasFilter = '';
      sembunyikanPanelDetailKelas();
    } else if (!selectedKelasFilter && !cariPanelDetailKelas() && !activeDetailPanelEl) {
      selectedKelasFilter = kelasSet[0];
    }

    renderListAntreanKelas();
    renderTabelAntrean();
    bersihkanTombolSemuaKelasStatik();
  } catch (err) {
    console.error("Gagal memuat antrean:", err);
  }
}

function renderListAntreanKelas() {
  const container = document.getElementById('filterKelasContainer');
  const statusText = document.getElementById('antreanStatusText');
  if (!container) return;

  const kelasSet = [...new Set(uploadedMahasiswaList.map(m => m.nama_kelas))];

  if (statusText) {
    if (kelasSet.length === 0) {
      statusText.innerText = 'Belum ada data mahasiswa dalam antrean. Silakan upload file Excel di atas.';
    } else {
      const prodiSetAntrean = [...new Set(uploadedMahasiswaList.map(m => m.program_studi).filter(Boolean))];
      const infoProdi = prodiSetAntrean.length > 1 ? ` dari ${prodiSetAntrean.length} Program Studi` : '';
      statusText.innerText = `Terdapat ${kelasSet.length} kelas (${uploadedMahasiswaList.length} mahasiswa)${infoProdi} dalam antrean. Klik tombol "Detail" untuk melihat nama mahasiswa dan mengatur sesi ujian.`;
    }
  }

  if (kelasSet.length === 0) {
    container.innerHTML = `
      <div class="w-full py-8 px-4 text-center text-slate-400 text-xs italic border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
        Belum ada kelas dalam antrean. Silakan unggah file Excel di atas.
      </div>
    `;
    return;
  }

  const rowsHtml = kelasSet.map((k, idx) => {
    const anggota = uploadedMahasiswaList.filter(m => m.nama_kelas === k);
    const prodiLabel = (anggota[0] && anggota[0].program_studi) ? anggota[0].program_studi : '-';
    const isActive = selectedKelasFilter === k;
    const kHtml = escapeHtml(k);
    const kJs = escapeJsAttr(k);

    return `
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl border transition-all ${
        isActive
          ? 'bg-emerald-50/70 border-polnes-main shadow-sm'
          : 'bg-slate-50/70 border-slate-200 hover:bg-slate-50'
      }">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0 ${
            isActive ? 'bg-polnes-main text-white' : 'bg-slate-200 text-slate-600'
          }">${idx + 1}</div>
          <div class="min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-sm font-extrabold text-slate-800">${kHtml}</span>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">${anggota.length} Mahasiswa</span>
            </div>
            <p class="text-[11px] font-semibold text-sky-700 uppercase truncate mt-0.5">${escapeHtml(prodiLabel)}</p>
          </div>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <button type="button" onclick="bukaDetailKelas('${kJs}')" class="px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 ${
            isActive
              ? 'bg-emerald-700 text-white hover:bg-emerald-800'
              : 'bg-polnes-main text-white hover:bg-emerald-600'
          }">
            <i class="ri-eye-line"></i> Detail
          </button>
          <button type="button" onclick="hapusKelasDariAntrean('${kJs}')" title="Hapus kelas ${kHtml} dari antrean" class="px-2.5 py-1.5 bg-white border border-slate-200 hover:bg-rose-500 hover:border-rose-500 hover:text-white text-slate-600 rounded-lg text-xs font-bold transition-all flex items-center gap-1">
            <i class="ri-delete-bin-line"></i>
          </button>
        </div>
      </div>
    `;
  }).join('');

  container.innerHTML = `<div class="w-full space-y-2.5">${rowsHtml}</div>`;
}

function renderFilterKelasButtons() {
  renderListAntreanKelas();
}

function filterKelas(namaKelas) {
  bukaDetailKelas(namaKelas);
}

function bukaDetailKelas(namaKelas) {
  const anggota = uploadedMahasiswaList.filter(m => m.nama_kelas === namaKelas);
  if (anggota.length === 0) return;

  selectedKelasFilter = namaKelas;

  const prodiAktif = anggota[0].program_studi || '';
  const mSem = String(namaKelas).match(/\d+/);
  const semDefault = mSem ? parseInt(mSem[0], 10) : '';

  const judulEl = document.getElementById('detailKelasJudul');
  if (judulEl) {
    judulEl.innerText = `Detail Kelas: ${namaKelas} (${anggota.length} Mahasiswa)`;
  }

  const labelHapusBtn = document.getElementById('labelHapusKelasBtn');
  if (labelHapusBtn) {
    labelHapusBtn.innerText = `Hapus ${namaKelas}`;
  }

  const inputKelasJadwal = document.getElementById('inputKelasJadwal');
  if (inputKelasJadwal) {
    inputKelasJadwal.value = namaKelas;
  }

  updateOpsiSemesterDariProdi(prodiAktif, semDefault);
  renderListAntreanKelas();
  renderTabelAntrean();

  const panel = tampilkanPanelDetailKelas();
  if (panel && typeof panel.scrollIntoView === 'function') {
    setTimeout(() => {
      panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  }
}

function tutupDetailKelas() {
  selectedKelasFilter = '';
  sembunyikanPanelDetailKelas();
  renderListAntreanKelas();
}

function renderTabelAntrean() {
  const tbody = getTabelAntreanTbody();
  if (!tbody) return;

  const filteredList = selectedKelasFilter
    ? uploadedMahasiswaList.filter(m => m.nama_kelas === selectedKelasFilter)
    : [];

  if (filteredList.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="px-4 py-8 text-center text-slate-400 text-xs italic">Pilih tombol "Detail" pada salah satu kelas di atas untuk melihat daftar nama mahasiswa.</td></tr>`;
    return;
  }

  const masterCb = document.querySelector('thead input[type="checkbox"]');
  if (masterCb) masterCb.checked = true;

  tbody.innerHTML = filteredList.map((mhs, idx) => {
    const autoMeja = `STUDENT${String(idx + 1).padStart(2, '0')}`;
    return `
      <tr class="hover:bg-slate-50 transition-colors">
        <td class="px-4 py-3 text-center">
          <input type="checkbox" value="${escapeHtml(mhs.id)}" class="mhs-checkbox rounded text-polnes-main cursor-pointer" checked>
        </td>
        <td class="px-4 py-3 text-xs font-semibold">${idx + 1}</td>
        <td class="px-4 py-3 text-xs font-bold text-slate-800">${escapeHtml(mhs.nim)}</td>
        <td class="px-4 py-3 text-xs font-medium">${escapeHtml(mhs.nama)}</td>
        <td class="px-4 py-3 text-xs font-semibold text-slate-600">${escapeHtml(mhs.nama_kelas)}</td>
        <td class="px-4 py-3 text-[11px] font-bold text-sky-700 uppercase">${escapeHtml(mhs.program_studi || '-')}</td>
        <td class="px-4 py-3 text-xs font-mono font-bold text-emerald-600">${autoMeja}</td>
      </tr>
    `;
  }).join('');
}

function toggleSelectAllMhs(masterCheckbox) {
  const checkboxes = document.querySelectorAll('.mhs-checkbox');
  checkboxes.forEach(cb => cb.checked = masterCheckbox.checked);
}

async function hapusKelasDariAntrean(namaKelas) {
  if (!confirm(`Yakin ingin menghapus seluruh mahasiswa kelas "${namaKelas}" dari antrean?`)) return;

  try {
    const { error } = await window.supabaseClient
      .from('antrean_mahasiswa')
      .delete()
      .eq('nama_kelas', namaKelas);

    if (error) throw error;

    if (selectedKelasFilter === namaKelas) {
      selectedKelasFilter = '';
      sembunyikanPanelDetailKelas();
    }

    alert(`Kelas "${namaKelas}" berhasil dihapus dari antrean.`);
    await loadAntreanDariSupabase();
  } catch (err) {
    alert("Gagal menghapus kelas dari antrean: " + err.message);
  }
}

async function hapusKelasAntreanSaatIni() {
  if (!selectedKelasFilter) {
    alert("Pilih salah satu kelas terlebih dahulu.");
    return;
  }
  await hapusKelasDariAntrean(selectedKelasFilter);
}

/* ============================================================================
 * KUNCI SESI UJIAN, HISTORI, & PDF BERITA ACARA
 * ============================================================================ */

async function kunciSesiUjianKeSupabase() {
  const checkboxes = document.querySelectorAll('.mhs-checkbox:checked');
  if (checkboxes.length === 0) {
    alert("Pilih minimal 1 mahasiswa yang akan dimasukkan ke sesi ujian!");
    return;
  }

  const jenisTes = document.getElementById('selectJenisTes').value;
  const tanggal = document.getElementById('inputTanggalUjian').value;
  const sesi = document.getElementById('selectSesi').value;
  const ruangLabDipilih = document.getElementById('selectLab').value;
  const inputKelasJadwal = document.getElementById('inputKelasJadwal');

  if (!tanggal) {
    alert("Harap tentukan tanggal ujian terlebih dahulu!");
    return;
  }

  const selectedIds = Array.from(checkboxes).map(cb => parseInt(cb.value, 10));
  const mahasiswaTerpilih = uploadedMahasiswaList.filter(m => selectedIds.includes(m.id));
  const jumlahDipilih = mahasiswaTerpilih.length;

  if (jumlahDipilih > 30) {
    alert(`[DITOLAK] Kapasitas ${ruangLabDipilih} maksimal adalah 30 mahasiswa! Anda memilih ${jumlahDipilih} mahasiswa.`);
    return;
  }

  const kelasBawaan = [...new Set(mahasiswaTerpilih.map(m => m.nama_kelas))].join(', ');
  const kelasFinal = (inputKelasJadwal && inputKelasJadwal.value.trim())
    ? inputKelasJadwal.value.trim().toUpperCase()
    : kelasBawaan.toUpperCase();

  try {
    const seluruhJadwal = await fetchSemuaBarisSupabase('jadwal_log', '*', 'id', false);

    const daftarKelasFinal = splitDaftarKelas(kelasFinal);
    const jadwalDuplikat = (seluruhJadwal || []).find(j =>
      splitDaftarKelas(j.nama_kelas).some(k => daftarKelasFinal.includes(k))
    );
    if (jadwalDuplikat) {
      alert(`[DITOLAK] Nama kelas "${jadwalDuplikat.nama_kelas}" sudah pernah dikunci pada ${jadwalDuplikat.tanggal} (${jadwalDuplikat.sesi} - ${jadwalDuplikat.ruang_lab})! Ubah nama kelas atau hapus histori lama jika memang ingin menjadwalkan ulang.`);
      return;
    }

    const sesiAktifList = (seluruhJadwal || []).filter(
      s => s.tanggal === tanggal && s.sesi === sesi
    );

    const labSudahDipakai = sesiAktifList.find(s => s.ruang_lab === ruangLabDipilih);
    if (labSudahDipakai) {
      alert(`[DITOLAK] ${ruangLabDipilih} pada tanggal ${tanggal} (${sesi}) sudah digunakan oleh kelas "${labSudahDipakai.nama_kelas}" (${labSudahDipakai.jenis_tes})! Lab fisik tidak dapat digunakan bersamaan.`);
      return;
    }

    const labLain = sesiAktifList.find(s => s.ruang_lab !== ruangLabDipilih);
    if (labLain && labLain.jumlah_mhs === 30 && jumlahDipilih === 30) {
      alert(`[DITOLAK] Aturan UPA Bahasa: Lab pasangan (${labLain.ruang_lab}) sudah berisi 30 mahasiswa penuh. Lab ${ruangLabDipilih} tidak boleh sama-sama 30 orang penuh di sesi yang sama!`);
      return;
    }

    if (!confirm(`Yakin ingin mengunci ${jumlahDipilih} mahasiswa ke sesi ${sesi} (${ruangLabDipilih}) untuk kelas ${kelasFinal}?`)) {
      return;
    }

    const { data: jadwalData, error: jadwalErr } = await window.supabaseClient
      .from('jadwal_log')
      .insert([{
        jenis_tes: jenisTes,
        tanggal: tanggal,
        sesi: sesi,
        ruang_lab: ruangLabDipilih,
        nama_kelas: kelasFinal,
        jumlah_mhs: jumlahDipilih,
        status: 'TERKUNCI'
      }])
      .select();

    if (jadwalErr) throw jadwalErr;
    const jadwalId = jadwalData[0].id;

    const pesertaPayload = mahasiswaTerpilih.map((m, idx) => ({
      jadwal_id: jadwalId,
      nim: m.nim,
      nama: m.nama,
      nama_kelas: kelasFinal,
      program_studi: m.program_studi,
      id_meja: `STUDENT${String(idx + 1).padStart(2, '0')}`
    }));

    const { error: pesertaErr } = await window.supabaseClient
      .from('peserta_ujian')
      .insert(pesertaPayload);

    if (pesertaErr) throw pesertaErr;

    const { error: deleteErr } = await window.supabaseClient
      .from('antrean_mahasiswa')
      .delete()
      .in('id', selectedIds);

    if (deleteErr) throw deleteErr;

    let catatanRekap = '';
    try {
      const hasilRekap = await sinkronkanRekapSaatKunciSesi({
        jadwalId,
        jenisTes,
        tanggal,
        sesi,
        ruangLab: ruangLabDipilih,
        namaKelas: kelasFinal,
        jumlahMhs: jumlahDipilih,
        mahasiswaTerpilih
      });
      if (hasilRekap && hasilRekap.tableMissing) {
        catatanRekap = '\n\nCatatan: Rekap Jadwal belum tersinkron karena tabel Supabase belum dibuat (jalankan sql_rekap_jadwal.sql).';
      } else if (hasilRekap && hasilRekap.errorMsg) {
        catatanRekap = `\n\nCatatan: Sesi terkunci, tetapi sinkron Rekap Jadwal gagal (${hasilRekap.errorMsg}). Anda dapat menariknya nanti dari tombol "Tarik Jadwal Lama" di modal Rekap Jadwal.`;
      }
    } catch (rekapErr) {
      catatanRekap = `\n\nCatatan: Sesi terkunci, tetapi sinkron Rekap Jadwal gagal (${rekapErr.message}).`;
    }

    alert("Sesi ujian berhasil dikunci dan disimpan ke database!" + catatanRekap);

    selectedKelasFilter = '';
    sembunyikanPanelDetailKelas();
    await loadAntreanDariSupabase();
    await loadHistoriJadwalDariSupabase();
  } catch (err) {
    alert("Gagal mengunci sesi ujian: " + err.message);
  }
}

async function hapusAntreanSupabase() {
  if (!confirm("Yakin ingin menghapus seluruh data yang ada di antrean saat ini?")) return;

  try {
    const { error } = await window.supabaseClient
      .from('antrean_mahasiswa')
      .delete()
      .neq('id', 0);

    if (error) throw error;

    selectedKelasFilter = '';
    sembunyikanPanelDetailKelas();
    alert("Antrean berhasil dibersihkan.");
    await loadAntreanDariSupabase();
  } catch (err) {
    alert("Gagal menghapus antrean: " + err.message);
  }
}

async function loadHistoriJadwalDariSupabase() {
  ensureTombolRekapDiHistori();
  const tbody = document.getElementById('tabelHistoriJadwalBody');
  if (!tbody) return;

  try {
    const { data, error } = await window.supabaseClient
      .from('jadwal_log')
      .select('*')
      .order('id', { ascending: false });

    if (error) throw error;

    if (!data || data.length === 0) {
      tbody.innerHTML = `<tr><td colspan="9" class="px-4 py-6 text-center text-slate-400 text-xs italic">Belum ada riwayat sesi jadwal yang dikunci.</td></tr>`;
      return;
    }

    tbody.innerHTML = data.map((item, idx) => `
      <tr class="hover:bg-slate-50 transition-colors border-b border-slate-100">
        <td class="px-4 py-3 text-xs font-semibold border-r border-slate-100">${idx + 1}</td>
        <td class="px-4 py-3 text-xs font-bold text-polnes-dark border-r border-slate-100">${escapeHtml(item.jenis_tes)}</td>
        <td class="px-4 py-3 text-xs font-semibold text-slate-700 border-r border-slate-100">${escapeHtml(item.nama_kelas)}</td>
        <td class="px-4 py-3 text-xs text-slate-600 border-r border-slate-100">${escapeHtml(item.tanggal)}</td>
        <td class="px-4 py-3 text-xs font-medium text-sky-700 border-r border-slate-100">${escapeHtml(item.sesi)}</td>
        <td class="px-4 py-3 text-xs font-bold text-emerald-600 border-r border-slate-100">${escapeHtml(item.ruang_lab)}</td>
        <td class="px-4 py-3 text-xs text-center font-bold border-r border-slate-100">${escapeHtml(item.jumlah_mhs)}</td>
        <td class="px-4 py-3 text-xs border-r border-slate-100 text-center">
          <span class="bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded text-[10px] font-bold uppercase">${escapeHtml(item.status)}</span>
        </td>
        <td class="px-4 py-3 text-xs">
          <div class="flex items-center justify-center gap-1.5">
            <button onclick="bukaPreviewPDF(${Number(item.id)})" class="px-2.5 py-1.5 bg-rose-500 hover:bg-rose-600 text-white rounded-lg text-[10px] font-bold transition-all shadow-sm flex items-center gap-1">
              <i class="ri-file-pdf-line"></i> PDF
            </button>
            <button type="button" onclick="bukaModalEditHistori(${Number(item.id)})" title="Edit jadwal sesi ini" class="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-[10px] font-bold transition-all shadow-sm flex items-center gap-1 whitespace-nowrap">
              <i class="ri-pencil-line"></i> Edit
            </button>
            <button onclick="hapusHistoriJadwal(${Number(item.id)})" class="px-2 py-1.5 bg-slate-200 hover:bg-rose-500 hover:text-white text-slate-600 rounded-lg text-[10px] transition-all">
              <i class="ri-delete-bin-line"></i>
            </button>
          </div>
        </td>
      </tr>
    `).join('');
    ensureTombolRekapDiHistori();
  } catch (err) {
    console.error("Gagal memuat histori jadwal:", err);
  }
}

async function hapusHistoriJadwal(id) {
  if (!confirm("Hapus histori sesi ini? Peserta di dalam sesi ini juga akan dihapus.\n\nJika sesi ini ada di Rekap Jadwal periode AKTIF, barisnya ikut dihapus (periode arsip/SELESAI tetap aman).")) return;

  try {
    await window.supabaseClient.from('peserta_ujian').delete().eq('jadwal_id', id);
    const { error } = await window.supabaseClient.from('jadwal_log').delete().eq('id', id);

    if (error) throw error;

    await hapusItemRekapSaatHapusHistori(id);
    await loadHistoriJadwalDariSupabase();
    alert("Histori berhasil dihapus.");
  } catch (err) {
    alert("Gagal menghapus: " + err.message);
  }
}

let activePdfObjectUrl = null;

function formatTitleCaseIndo(teks) {
  const bersih = normalisasiTeks(teks).toLowerCase();
  if (!bersih) return '';
  return bersih.replace(/(^|[\s\-(./])([a-z])/g, (_, sep, ch) => sep + ch.toUpperCase());
}

function formatProdiUntukJudul(prodiRaw) {
  const hasil = formatTitleCaseIndo(prodiRaw);
  if (!hasil) return '-';
  return hasil
    .replace(/\b(d3|d4|s1|ii|iii|iv)\b/gi, (m) => m.toUpperCase())
    .replace(/\s+(Dan|Di|Ke)\s+/g, (_, kata) => ` ${kata.toLowerCase()} `);
}

function formatHariTanggalIndo(tanggalStr) {
  const namaHari = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const namaBulan = [
    '', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  const m = String(tanggalStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) {
    const tahun = parseInt(m[1], 10);
    const bulan = parseInt(m[2], 10);
    const hariAngka = parseInt(m[3], 10);
    const dt = new Date(tahun, bulan - 1, hariAngka);
    return {
      hari: namaHari[dt.getDay()] || '-',
      tanggal: `${hariAngka} ${namaBulan[bulan] || m[2]} ${tahun}`,
      tahun: String(tahun)
    };
  }

  return {
    hari: '-',
    tanggal: normalisasiTeks(tanggalStr) || '-',
    tahun: String(new Date().getFullYear())
  };
}

function formatPukulDariSesi(sesiStr) {
  const s = normalisasiTeks(sesiStr);
  if (!s) return '-';
  const m = s.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (m) {
    const label = formatTitleCaseIndo(m[1].trim());
    const jam = m[2].trim();
    return label ? `${jam} (${label})` : jam;
  }
  return s;
}

function urutkanPesertaUntukPdf(list) {
  return [...(list || [])].sort((a, b) => {
    const ma = String(a.id_meja || '').match(/\d+/);
    const mb = String(b.id_meja || '').match(/\d+/);
    if (ma && mb) {
      const diff = parseInt(ma[0], 10) - parseInt(mb[0], 10);
      if (diff !== 0) return diff;
    }
    return String(a.id_meja || a.nim || '').localeCompare(String(b.id_meja || b.nim || ''));
  });
}

function muatLogoProporsional(src, maxSizeMm = 21) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const ratio = img.naturalWidth && img.naturalHeight
        ? img.naturalWidth / img.naturalHeight
        : 1;
      const w = ratio >= 1 ? maxSizeMm : maxSizeMm * ratio;
      const h = ratio >= 1 ? maxSizeMm / ratio : maxSizeMm;
      resolve({ img, w, h });
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// --- GENERATE DAFTAR HADIR PDF (FORMAT RESMI POLNES + TTD RAPI TEGAS + 1 HALAMAN A4) ---
async function bukaPreviewPDF(jadwalId) {
  try {
    const { data: jadwalData, error: jadwalErr } = await window.supabaseClient
      .from('jadwal_log')
      .select('*')
      .eq('id', jadwalId)
      .single();

    if (jadwalErr) throw jadwalErr;

    const { data: pesertaRaw, error: pesertaErr } = await window.supabaseClient
      .from('peserta_ujian')
      .select('*')
      .eq('jadwal_id', jadwalId)
      .order('id_meja', { ascending: true });

    if (pesertaErr) throw pesertaErr;

    if (!jadwalData || !Array.isArray(pesertaRaw)) {
      alert("Data sesi tidak ditemukan.");
      return;
    }

    const pesertaData = urutkanPesertaUntukPdf(pesertaRaw);
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('p', 'mm', 'a4');

    const marginLeft = 15;
    const marginRight = 15;
    const pageWidth = 210;
    const pageRight = pageWidth - marginRight; // 195 mm
    const logoBoxSize = 21;
    const kopCenterX = (marginLeft + logoBoxSize + 2 + pageRight) / 2; // 116.5 mm

    // Logo Polnes proporsional di sisi kiri kop
    const logo = await muatLogoProporsional('./img/polnes.png', logoBoxSize);
    if (logo) {
      try {
        doc.addImage(
          logo.img,
          'PNG',
          marginLeft + (logoBoxSize - logo.w) / 2,
          9 + (logoBoxSize - logo.h) / 2,
          logo.w,
          logo.h
        );
      } catch (_) {}
    }

    // --- KOP SURAT (sesuai contoh daftar hadir) ---
    // Catatan: jika ingin kembali ke nomenklatur baru, ubah 2 baris bertanda [*] di bawah.
    doc.setTextColor(0, 0, 0);
    doc.setFont("times", "normal");
    doc.setFontSize(10.5);
    doc.text("KEMENTERIAN PENDIDIKAN TINGGI, SAINS, DAN TEKNOLOGI", kopCenterX, 11.5, { align: "center" });

    doc.setFont("times", "bold");
    doc.setFontSize(13.5);
    doc.text("POLITEKNIK NEGERI SAMARINDA", kopCenterX, 16.5, { align: "center" });

    doc.setFontSize(12);
    doc.text("UPT. BAHASA", kopCenterX, 21.0, { align: "center" }); // [*] Ubah ke "UNIT PENGELOLA AKADEMIK (UPA) BAHASA" bila perlu

    doc.setFont("times", "normal");
    doc.setFontSize(8);
    doc.text("Jalan Dr. Ciptomangunkusumo Kampus Gunung Panjang Samarinda", kopCenterX, 24.5, { align: "center" }); // [*] Ubah ke alamat Gunung Lipan 75131 bila perlu
    doc.text("Telepon :PABX(0541)260588- 260553-262018 FAX (0541) 260355", kopCenterX, 27.3, { align: "center" });
    doc.text("Website: www.polnes.ac.id   Email : polnes@polnes.ac.id", kopCenterX, 30.1, { align: "center" });

    // Garis pemisah hitam tunggal di bawah kop
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.55);
    doc.line(marginLeft, 32.5, pageRight, 32.5);

    // --- JUDUL DOKUMEN ---
    const infoTanggal = formatHariTanggalIndo(jadwalData.tanggal);
    const jenisTesLabel = String(jadwalData.jenis_tes || '').trim().toUpperCase() || '-';
    const prodiUnik = [...new Set(
      pesertaData.map(p => normalisasiTeks(p.program_studi)).filter(Boolean)
    )];
    const prodiLabel = prodiUnik.length > 0
      ? prodiUnik.map(formatProdiUntukJudul).join(' / ')
      : '-';
    const kelasRaw = normalisasiTeks(jadwalData.nama_kelas) || '-';
    const kelasLabel = /^kelas\b/i.test(kelasRaw) ? kelasRaw : `Kelas ${kelasRaw}`;

    doc.setFont("times", "normal");
    doc.setFontSize(11);
    doc.text(`Daftar Hadir Peserta ${jenisTesLabel} Tahun ${infoTanggal.tahun}`, pageWidth / 2, 38.5, { align: "center" });
    doc.text(`Program Studi ${prodiLabel}`, pageWidth / 2, 43.5, { align: "center" });
    doc.text(kelasLabel, pageWidth / 2, 48.5, { align: "center" });

    // --- BLOK METADATA (ITALIC) ---
    doc.setFontSize(10);
    const metaY = 54.5;
    const metaStep = 4.6;
    const metaRows = [
      ['Hari', infoTanggal.hari],
      ['Tanggal', infoTanggal.tanggal],
      ['Ruang', normalisasiTeks(jadwalData.ruang_lab) || '-'],
      ['Pukul', formatPukulDariSesi(jadwalData.sesi)]
    ];

    metaRows.forEach(([label, nilai], idx) => {
      const y = metaY + idx * metaStep;
      doc.setFont("times", "italic");
      doc.text(label, marginLeft, y);
      doc.text(":", marginLeft + 17, y);
      doc.setFont("times", "normal");
      doc.text(String(nilai), marginLeft + 20, y);
    });

    // --- TABEL DAFTAR HADIR (No | Nama | Nim | Tanda Tangan 2 kolom rapi & tegas) ---
    const bodyRows = pesertaData.map((p, index) => [
      String(index + 1),
      formatTitleCaseIndo(p.nama || '-'),
      String(p.nim || '-'),
      '',
      ''
    ]);

    // Aturan baris kosong tambahan untuk peserta susulan:
    // - >= 30 mahasiswa      : 0 baris kosong (tidak dilebihkan)
    // - 25 s.d. 29 mahasiswa : tambah sampai pas 30 (25->+5, 26->+4, 27->+3, 28->+2, 29->+1)
    // - < 25 mahasiswa       : cukup 5 baris kosong (mis. 10->15, 23->28, 24->29)
    const jumlahBarisKosong = pesertaData.length >= 30
      ? 0
      : (pesertaData.length >= 25 ? 30 - pesertaData.length : 5);
    for (let i = 0; i < jumlahBarisKosong; i++) {
      bodyRows.push(['', '', '', '', '']);
    }

    // Mode garis Tanda Tangan:
    // - 'paired' = kotak sejajar per 2 baris sesuai contoh Excel (30 baris = tepat 30 kotak seragam)
    // - 'zigzag' = garis horizontal selang-seling 1 baris (tegas tanpa putus)
    const MODE_TTD = 'paired';

    const totalRows = bodyRows.length;
    const rowHeightMm = totalRows <= 24 ? 6.2 : (totalRows <= 27 ? 5.8 : 5.5);
    const THIN = 0.3;
    const THICK = 0.6;

    const autoTableFn = doc.autoTable || window.jspdf.jsAutoTable;
    if (typeof autoTableFn !== 'function') {
      throw new Error("Library autoTable tidak terdeteksi.");
    }

    // Simpan koordinat sel per halaman agar seluruh garis digambar ulang di didDrawPage
    // setelah background putih selesai dirender (mencegah garis hilang/tertimpa/putus-putus)
    let pageHeadCells = [];
    let pageBodyRows = {};

    doc.autoTable({
      startY: 72.5,
      margin: { left: marginLeft, right: marginRight, top: 15, bottom: 12 },
      head: [[
        { content: 'No', styles: { halign: 'center', valign: 'middle' } },
        { content: 'Nama', styles: { halign: 'center', valign: 'middle' } },
        { content: 'Nim', styles: { halign: 'center', valign: 'middle' } },
        { content: 'Tanda Tangan', colSpan: 2, styles: { halign: 'center', valign: 'middle' } }
      ]],
      body: bodyRows,
      theme: 'plain',
      showHead: 'everyPage',
      rowPageBreak: 'avoid',
      headStyles: {
        font: 'times',
        fontStyle: 'bold',
        fontSize: 10,
        textColor: [0, 0, 0],
        fillColor: [255, 255, 255],
        lineWidth: 0,
        minCellHeight: 8.5,
        cellPadding: { top: 1.8, right: 1.5, bottom: 1.8, left: 1.5 }
      },
      styles: {
        font: 'times',
        fontStyle: 'normal',
        fontSize: 9,
        textColor: [0, 0, 0],
        fillColor: [255, 255, 255],
        lineWidth: 0,
        valign: 'middle',
        minCellHeight: rowHeightMm,
        cellPadding: { top: 0.9, right: 2, bottom: 0.9, left: 2 }
      },
      columnStyles: {
        0: { cellWidth: 11, halign: 'center', cellPadding: { top: 0.9, right: 0.8, bottom: 0.9, left: 0.8 } },
        1: { cellWidth: 82, halign: 'left' },
        2: { cellWidth: 31, halign: 'center', cellPadding: { top: 0.9, right: 1, bottom: 0.9, left: 1 } },
        3: { cellWidth: 28, halign: 'center' },
        4: { cellWidth: 28, halign: 'center' }
      },
      didDrawCell: (data) => {
        if (data.section === 'head') {
          pageHeadCells.push({
            col: data.column.index,
            x: data.cell.x,
            y: data.cell.y,
            w: data.cell.width,
            h: data.cell.height
          });
          return;
        }

        if (data.section === 'body') {
          const rIdx = data.row.index;
          if (!pageBodyRows[rIdx]) {
            pageBodyRows[rIdx] = {
              rowIndex: rIdx,
              y: data.cell.y,
              h: data.cell.height,
              cols: {}
            };
          }
          pageBodyRows[rIdx].cols[data.column.index] = {
            x: data.cell.x,
            w: data.cell.width
          };
          if (data.cell.height > pageBodyRows[rIdx].h) {
            pageBodyRows[rIdx].h = data.cell.height;
          }
        }
      },
      didDrawPage: () => {
        doc.setDrawColor(0, 0, 0);
        doc.setLineCap('square');

        // 1. Gambar seluruh garis HEADER (utuh & tegas)
        if (pageHeadCells.length > 0) {
          const headTop = Math.min(...pageHeadCells.map(c => c.y));
          const headBottom = Math.max(...pageHeadCells.map(c => c.y + c.h));
          const headLeft = Math.min(...pageHeadCells.map(c => c.x));
          const headRight = Math.max(...pageHeadCells.map(c => c.x + c.w));

          doc.setLineWidth(THICK);
          doc.line(headLeft, headTop, headRight, headTop);
          doc.line(headLeft, headBottom, headRight, headBottom);
          doc.line(headLeft, headTop, headLeft, headBottom);
          doc.line(headRight, headTop, headRight, headBottom);

          doc.setLineWidth(THIN);
          pageHeadCells.forEach((c) => {
            if (c.col > 0) {
              doc.line(c.x, headTop, c.x, headBottom);
            }
          });
        }

        // 2. Gambar seluruh garis BODY + kolom Tanda Tangan dalam satu lintasan
        const pageRows = Object.values(pageBodyRows).sort((a, b) => a.rowIndex - b.rowIndex);
        if (pageRows.length > 0) {
          const sample = pageRows[0].cols;
          const x0 = sample[0] ? sample[0].x : marginLeft;
          const x1 = sample[1] ? sample[1].x : x0 + 11;
          const x2 = sample[2] ? sample[2].x : x1 + 82;
          const x3 = sample[3] ? sample[3].x : x2 + 31;
          const x4 = sample[4] ? sample[4].x : x3 + 28;
          const x5 = sample[4] ? sample[4].x + sample[4].w : x4 + 28;

          const bodyTop = pageRows[0].y;
          const lastRowObj = pageRows[pageRows.length - 1];
          const bodyBottom = lastRowObj.y + lastRowObj.h;

          // Garis horizontal internal (tidak pernah tertimpa fillColor putih baris berikutnya)
          doc.setLineWidth(THIN);
          for (let i = 0; i < pageRows.length - 1; i++) {
            const r = pageRows[i];
            const yLine = r.y + r.h;
            const noUrut = r.rowIndex + 1;

            // Kolom No | Nama | Nim: selalu bergaris tegas di tiap baris
            doc.line(x0, yLine, x3, yLine);

            // Kolom Tanda Tangan
            if (MODE_TTD === 'paired') {
              // Sejajar per 2 baris sesuai contoh Excel: 30 baris = 15 pasang x 2 = tepat 30 kotak
              if (noUrut % 2 === 0) {
                doc.line(x3, yLine, x5, yLine);
              }
            } else {
              // Zig-zag selang-seling 1 baris
              if (noUrut % 2 === 0) {
                doc.line(x3, yLine, x4, yLine); // kiri tutup di baris genap
              } else {
                doc.line(x4, yLine, x5, yLine); // kanan tutup di baris ganjil
              }
            }
          }

          // Garis vertikal utuh dari atas ke bawah
          doc.setLineWidth(THIN);
          doc.line(x1, bodyTop, x1, bodyBottom); // pemisah No | Nama
          doc.line(x2, bodyTop, x2, bodyBottom); // pemisah Nama | Nim
          doc.line(x3, bodyTop, x3, bodyBottom); // pemisah Nim | Tanda Tangan
          doc.line(x4, bodyTop, x4, bodyBottom); // pemisah tengah Tanda Tangan kiri | kanan

          // Bingkai luar kiri, kanan, dan bawah tebal
          doc.setLineWidth(THICK);
          doc.line(x0, bodyTop, x0, bodyBottom);
          doc.line(x5, bodyTop, x5, bodyBottom);
          doc.line(x0, bodyBottom, x5, bodyBottom);
        }

        // Reset agar halaman berikutnya (bila multi-halaman) tergambar bersih
        pageHeadCells = [];
        pageBodyRows = {};
      }
    });

    // --- TANDA TANGAN PENGAWAS (DIGESER KE KANAN, SEJAJAR KOLOM TANDA TANGAN) ---
    let finalY = doc.lastAutoTable ? doc.lastAutoTable.finalY + 8 : 120;
    if (finalY + 23 > 287) {
      doc.addPage();
      finalY = 20;
    }

    const xPengawas = 139; // tepat sejajar tepi kiri kolom Tanda Tangan (15+11+82+31 = 139 mm)
    const lebarBlokPengawas = pageRight - xPengawas; // 56 mm (rata tepi kanan tabel di 195 mm)
    doc.setTextColor(0, 0, 0);
    doc.setFont("times", "normal");
    doc.setFontSize(10);

    const lebarTitik = doc.getTextWidth(".") || 0.88;
    const labelNip = "Nip";
    const titikNama = ".".repeat(Math.max(10, Math.floor(lebarBlokPengawas / lebarTitik)));
    const titikNip = ".".repeat(
      Math.max(5, Math.floor((lebarBlokPengawas - doc.getTextWidth(labelNip)) / lebarTitik))
    );

    doc.text("Pengawas,", xPengawas, finalY);
    doc.text(titikNama, xPengawas, finalY + 16);
    doc.text(labelNip + titikNip, xPengawas, finalY + 20.5);

    // --- TAMPILKAN DI MODAL PRATINJAU ---
    const pdfBlob = doc.output('blob');
    if (activePdfObjectUrl) {
      URL.revokeObjectURL(activePdfObjectUrl);
      activePdfObjectUrl = null;
    }
    activePdfObjectUrl = URL.createObjectURL(pdfBlob);

    const iframe = document.getElementById('pdfPreviewIframe');
    const modal = document.getElementById('pdfPreviewModal');

    if (iframe && modal) {
      iframe.src = activePdfObjectUrl;
      modal.classList.remove('hidden');

      const kelasSlug = kelasRaw.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
      const jenisSlug = jenisTesLabel.replace(/[^a-zA-Z0-9]+/g, '_');

      const btnDownload = document.getElementById('btnActionDownload');
      if (btnDownload) {
        btnDownload.onclick = () => {
          doc.save(`Daftar_Hadir_${jenisSlug}_${kelasSlug}_${jadwalData.tanggal}.pdf`);
        };
      }
      const btnPrint = document.getElementById('btnActionPrint');
      if (btnPrint) {
        btnPrint.onclick = () => {
          iframe.contentWindow.print();
        };
      }
    }
  } catch (err) {
    alert("Gagal membuat dokumen PDF: " + err.message);
  }
}

function tutupPreviewPDF() {
  const modal = document.getElementById('pdfPreviewModal');
  if (modal) modal.classList.add('hidden');
}
/* ============================================================================
 * FITUR EDIT HISTORI JADWAL SESI UJIAN TERKUNCI (MODAL DINAMIS + KONFIRMASI)
 * ============================================================================ */

let stateEditHistori = {
  jadwalLama: null,
  payloadBaru: null,
  sedangMenyimpan: false
};

function getOpsiSesiByJenisTes(jenisTes, sesiAktif = '') {
  const jenis = String(jenisTes || '').toUpperCase();
  let opsi = [];

  if (jenis === 'SSPECT') {
    opsi = [
      'SESI 1 (08.00 - 10.30 WITA)',
      'SESI 2 (10.30 - 13.00 WITA)',
      'SESI 3 (14.00 - 16.30 WITA)'
    ];
  } else {
    opsi = [
      'SESI 1 (08.00 - 10.00 WITA)',
      'SESI 2 (10.00 - 12.00 WITA)',
      'SESI 3 (14.00 - 16.00 WITA)'
    ];
  }

  const sesiClean = normalisasiTeks(sesiAktif);
  if (sesiClean && !opsi.some(o => o.toUpperCase() === sesiClean.toUpperCase())) {
    opsi.unshift(sesiClean);
  }
  return opsi;
}

function getOpsiSelectDariDom(elementId, fallbackList, nilaiAktif = '') {
  const el = document.getElementById(elementId);
  const hasil = [];

  if (el && el.tagName === 'SELECT') {
    Array.from(el.options).forEach(opt => {
      const val = normalisasiTeks(opt.value);
      if (val && !opt.disabled && !hasil.some(h => h.toUpperCase() === val.toUpperCase())) {
        hasil.push(val);
      }
    });
  }

  if (hasil.length === 0) {
    fallbackList.forEach(item => {
      const val = normalisasiTeks(item);
      if (val && !hasil.some(h => h.toUpperCase() === val.toUpperCase())) {
        hasil.push(val);
      }
    });
  }

  const aktifClean = normalisasiTeks(nilaiAktif);
  if (aktifClean && !hasil.some(h => h.toUpperCase() === aktifClean.toUpperCase())) {
    hasil.unshift(aktifClean);
  }

  return hasil;
}

function ensureModalEditHistori() {
  let modalEdit = document.getElementById('modalEditHistoriJadwal');
  let modalKonfirmasi = document.getElementById('modalKonfirmasiSimpanEditJadwal');

  if (!modalEdit) {
    modalEdit = document.createElement('div');
    modalEdit.id = 'modalEditHistoriJadwal';
    modalEdit.className = 'hidden fixed inset-0 bg-slate-900/60 backdrop-blur-sm items-center justify-center p-4';
    modalEdit.style.zIndex = '1000';
    modalEdit.innerHTML = `
      <div class="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden">
        <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center text-lg shrink-0">
              <i class="ri-edit-box-line"></i>
            </div>
            <div>
              <h3 class="text-sm sm:text-base font-extrabold text-slate-900 leading-tight">Edit Jadwal Sesi Ujian</h3>
              <p id="editHistoriSubtitle" class="text-[11px] text-slate-500 mt-0.5">Perbarui jadwal yang sudah terkunci</p>
            </div>
          </div>
          <button type="button" onclick="tutupModalEditHistori()" class="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-700 flex items-center justify-center transition-colors shrink-0" aria-label="Tutup">
            <i class="ri-close-line text-lg"></i>
          </button>
        </div>

        <form id="formEditHistoriJadwal" onsubmit="prosesKlikSimpanEditHistori(event)" class="p-6 space-y-4">
          <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs">
            <div class="min-w-0">
              <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Info Sesi Terkunci</span>
              <span id="editHistoriInfoRingkas" class="font-extrabold text-slate-800 truncate block">-</span>
            </div>
            <span id="editHistoriBadgeMhs" class="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold shrink-0">0 Mahasiswa</span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label for="editHistoriJenisTes" class="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">Jenis Tes *</label>
              <select id="editHistoriJenisTes" required onchange="perbaruiOpsiSesiEditHistori()" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 bg-white focus:border-amber-500 outline-none"></select>
            </div>

            <div>
              <label for="editHistoriTanggal" class="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">Tanggal Ujian *</label>
              <input type="date" id="editHistoriTanggal" required class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 bg-white focus:border-amber-500 outline-none">
            </div>
          </div>

          <div>
            <label for="editHistoriKelas" class="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">Nama Kelas *</label>
            <input type="text" id="editHistoriKelas" required placeholder="Contoh: 6A (TI)" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 bg-white uppercase focus:border-amber-500 outline-none">
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label for="editHistoriSesi" class="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">Sesi Ujian *</label>
              <select id="editHistoriSesi" required class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 bg-white focus:border-amber-500 outline-none"></select>
            </div>

            <div>
              <label for="editHistoriLab" class="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">Ruang Lab *</label>
              <select id="editHistoriLab" required class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 bg-white focus:border-amber-500 outline-none"></select>
            </div>
          </div>

          <div id="editHistoriErrorBox" class="hidden p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 text-[11px] font-bold leading-relaxed"></div>

          <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onclick="tutupModalEditHistori()" class="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors">
              Batal
            </button>
            <button type="submit" id="btnSubmitEditHistori" class="px-5 py-2 rounded-xl bg-polnes-main hover:bg-emerald-600 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition-all">
              <i class="ri-save-line text-sm"></i>
              <span>Simpan</span>
            </button>
          </div>
        </form>
      </div>
    `;

    modalEdit.addEventListener('click', (ev) => {
      if (ev.target === modalEdit && !stateEditHistori.sedangMenyimpan) {
        tutupModalEditHistori();
      }
    });

    document.body.appendChild(modalEdit);
  }

  if (!modalKonfirmasi) {
    modalKonfirmasi = document.createElement('div');
    modalKonfirmasi.id = 'modalKonfirmasiSimpanEditJadwal';
    modalKonfirmasi.className = 'hidden fixed inset-0 bg-slate-900/60 backdrop-blur-sm items-center justify-center p-4';
    modalKonfirmasi.style.zIndex = '1010';
    modalKonfirmasi.innerHTML = `
      <div class="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
        <div class="p-6 space-y-4">
          <div class="flex items-start gap-3">
            <div class="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center text-xl shrink-0">
              <i class="ri-question-line"></i>
            </div>
            <div>
              <h4 class="text-sm sm:text-base font-extrabold text-slate-900">Yakin ingin disimpan?</h4>
              <p class="text-xs text-slate-500 mt-1 leading-relaxed">
                Perubahan berikut akan langsung diperbarui pada data histori jadwal terkunci dan dokumen Berita Acara PDF:
              </p>
            </div>
          </div>

          <div id="listPerubahanEditHistori" class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] space-y-2 text-slate-700"></div>

          <div class="flex items-center justify-end gap-2 pt-2">
            <button type="button" id="btnBatalSimpanEditHistori" onclick="batalSimpanEditHistori()" class="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold transition-colors">
              Batal Simpan
            </button>
            <button type="button" id="btnYakinSimpanEditHistori" onclick="eksekusiSimpanEditHistori()" class="px-5 py-2 rounded-xl bg-polnes-main hover:bg-emerald-600 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition-all">
              <i class="ri-check-line text-sm"></i>
              <span>Yakin, Simpan</span>
            </button>
          </div>
        </div>
      </div>
    `;

    modalKonfirmasi.addEventListener('click', (ev) => {
      if (ev.target === modalKonfirmasi && !stateEditHistori.sedangMenyimpan) {
        batalSimpanEditHistori();
      }
    });

    document.body.appendChild(modalKonfirmasi);
  }

  if (!window.__listenerEscEditHistoriTerpasang) {
    document.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape' || stateEditHistori.sedangMenyimpan) return;
      const mKonf = document.getElementById('modalKonfirmasiSimpanEditJadwal');
      const mEdit = document.getElementById('modalEditHistoriJadwal');
      if (mKonf && !mKonf.classList.contains('hidden')) {
        batalSimpanEditHistori();
      } else if (mEdit && !mEdit.classList.contains('hidden')) {
        tutupModalEditHistori();
      }
    });
    window.__listenerEscEditHistoriTerpasang = true;
  }

  return { modalEdit, modalKonfirmasi };
}

function tampilkanErrorEditHistori(pesan) {
  const errorBox = document.getElementById('editHistoriErrorBox');
  if (!errorBox) return;
  if (pesan) {
    errorBox.textContent = pesan;
    errorBox.classList.remove('hidden');
  } else {
    errorBox.textContent = '';
    errorBox.classList.add('hidden');
  }
}

function perbaruiOpsiSesiEditHistori(sesiDipilih = '') {
  const selectJenis = document.getElementById('editHistoriJenisTes');
  const selectSesi = document.getElementById('editHistoriSesi');
  if (!selectJenis || !selectSesi) return;

  const sesiSaatIni = sesiDipilih || selectSesi.value || '';
  const daftarSesi = getOpsiSesiByJenisTes(selectJenis.value, sesiDipilih || '');

  selectSesi.innerHTML = daftarSesi
    .map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`)
    .join('');

  const matchExact = sesiDipilih
    ? daftarSesi.find(s => s.toUpperCase() === sesiDipilih.toUpperCase())
    : '';
  if (matchExact) {
    selectSesi.value = matchExact;
  } else {
    // Jika jenis tes berubah, sesuaikan nomor urut sesi (mis. SESI 1 -> SESI 1)
    const matchNomor = String(sesiSaatIni).match(/SESI\s*(\d+)/i);
    if (matchNomor) {
      const opsiCocok = daftarSesi.find(s => new RegExp(`SESI\\s*${matchNomor[1]}\\b`, 'i').test(s));
      if (opsiCocok) {
        selectSesi.value = opsiCocok;
      }
    }
  }
}

async function bukaModalEditHistori(jadwalId) {
  try {
    const { data: item, error } = await window.supabaseClient
      .from('jadwal_log')
      .select('*')
      .eq('id', jadwalId)
      .single();

    if (error) throw error;
    if (!item) {
      alert('Data jadwal tidak ditemukan.');
      return;
    }

    stateEditHistori.jadwalLama = item;
    stateEditHistori.payloadBaru = null;
    stateEditHistori.sedangMenyimpan = false;

    const { modalEdit } = ensureModalEditHistori();

    const selectJenis = document.getElementById('editHistoriJenisTes');
    const inputTanggal = document.getElementById('editHistoriTanggal');
    const inputKelas = document.getElementById('editHistoriKelas');
    const selectLab = document.getElementById('editHistoriLab');

    const opsiJenis = getOpsiSelectDariDom('selectJenisTes', ['TOEFL', 'SSPECT'], item.jenis_tes);
    selectJenis.innerHTML = opsiJenis
      .map(j => `<option value="${escapeHtml(j)}">${escapeHtml(j)}</option>`)
      .join('');
    const matchJenis = opsiJenis.find(j => j.toUpperCase() === normalisasiTeks(item.jenis_tes).toUpperCase());
    selectJenis.value = matchJenis || opsiJenis[0];

    const opsiLab = getOpsiSelectDariDom('selectLab', ['Lab A', 'Lab B'], item.ruang_lab);
    selectLab.innerHTML = opsiLab
      .map(l => `<option value="${escapeHtml(l)}">${escapeHtml(l)}</option>`)
      .join('');
    const matchLab = opsiLab.find(l => l.toUpperCase() === normalisasiTeks(item.ruang_lab).toUpperCase());
    selectLab.value = matchLab || opsiLab[0];

    inputTanggal.value = String(item.tanggal || '').slice(0, 10);
    inputKelas.value = normalisasiTeks(item.nama_kelas);

    perbaruiOpsiSesiEditHistori(normalisasiTeks(item.sesi));

    const infoRingkas = document.getElementById('editHistoriInfoRingkas');
    const badgeMhs = document.getElementById('editHistoriBadgeMhs');
    const subtitle = document.getElementById('editHistoriSubtitle');
    if (infoRingkas) infoRingkas.textContent = `${item.jenis_tes || '-'} • ${item.nama_kelas || '-'}`;
    if (badgeMhs) badgeMhs.textContent = `${Number(item.jumlah_mhs) || 0} Mahasiswa`;
    if (subtitle) subtitle.textContent = `ID Jadwal #${item.id} • Status: ${item.status || 'TERKUNCI'}`;

    tampilkanErrorEditHistori('');

    modalEdit.classList.remove('hidden');
    modalEdit.classList.add('flex');
    document.body.classList.add('overflow-hidden');
  } catch (err) {
    alert('Gagal memuat data jadwal untuk diedit: ' + err.message);
  }
}

function tutupModalEditHistori() {
  const modalEdit = document.getElementById('modalEditHistoriJadwal');
  const modalKonfirmasi = document.getElementById('modalKonfirmasiSimpanEditJadwal');

  if (modalKonfirmasi) {
    modalKonfirmasi.classList.add('hidden');
    modalKonfirmasi.classList.remove('flex');
  }
  if (modalEdit) {
    modalEdit.classList.add('hidden');
    modalEdit.classList.remove('flex');
  }

  document.body.classList.remove('overflow-hidden');
  stateEditHistori.jadwalLama = null;
  stateEditHistori.payloadBaru = null;
  stateEditHistori.sedangMenyimpan = false;
  tampilkanErrorEditHistori('');
}

function batalSimpanEditHistori() {
  const modalKonfirmasi = document.getElementById('modalKonfirmasiSimpanEditJadwal');
  if (modalKonfirmasi) {
    modalKonfirmasi.classList.add('hidden');
    modalKonfirmasi.classList.remove('flex');
  }
  stateEditHistori.payloadBaru = null;
}

async function prosesKlikSimpanEditHistori(e) {
  e.preventDefault();
  if (!stateEditHistori.jadwalLama || stateEditHistori.sedangMenyimpan) return;

  tampilkanErrorEditHistori('');

  const lama = stateEditHistori.jadwalLama;
  const jenisBaru = normalisasiTeks(document.getElementById('editHistoriJenisTes').value).toUpperCase();
  const tanggalBaru = normalisasiTeks(document.getElementById('editHistoriTanggal').value);
  const kelasBaru = normalisasiTeks(document.getElementById('editHistoriKelas').value).toUpperCase();
  const sesiBaru = normalisasiTeks(document.getElementById('editHistoriSesi').value);
  const labBaru = normalisasiTeks(document.getElementById('editHistoriLab').value);

  if (!jenisBaru || !tanggalBaru || !kelasBaru || !sesiBaru || !labBaru) {
    tampilkanErrorEditHistori('Semua kolom jadwal wajib diisi.');
    return;
  }

  const perubahan = [];
  if (String(lama.jenis_tes || '').toUpperCase() !== jenisBaru) {
    perubahan.push({ label: 'Jenis Tes', dari: lama.jenis_tes || '-', ke: jenisBaru });
  }
  if (normalisasiTeks(lama.nama_kelas).toUpperCase() !== kelasBaru) {
    perubahan.push({ label: 'Kelas', dari: lama.nama_kelas || '-', ke: kelasBaru });
  }
  if (String(lama.tanggal || '').slice(0, 10) !== tanggalBaru) {
    perubahan.push({ label: 'Tanggal', dari: lama.tanggal || '-', ke: tanggalBaru });
  }
  if (normalisasiTeks(lama.sesi) !== sesiBaru) {
    perubahan.push({ label: 'Sesi', dari: lama.sesi || '-', ke: sesiBaru });
  }
  if (normalisasiTeks(lama.ruang_lab).toUpperCase() !== labBaru.toUpperCase()) {
    perubahan.push({ label: 'Ruang Lab', dari: lama.ruang_lab || '-', ke: labBaru });
  }

  if (perubahan.length === 0) {
    tampilkanErrorEditHistori('Tidak ada perubahan data untuk disimpan.');
    return;
  }

  const btnSubmit = document.getElementById('btnSubmitEditHistori');
  const originalHtml = btnSubmit ? btnSubmit.innerHTML : '';
  if (btnSubmit) {
    btnSubmit.disabled = true;
    btnSubmit.innerHTML = '<span>Memeriksa jadwal...</span>';
  }

  try {
    const seluruhJadwal = await fetchSemuaBarisSupabase('jadwal_log', '*', 'id', false);
    const jadwalLain = (seluruhJadwal || []).filter(j => Number(j.id) !== Number(lama.id));

    // Validasi nama kelas ganda (kecuali baris yang sedang diedit)
    const daftarKelasBaru = splitDaftarKelas(kelasBaru);
    const jadwalDuplikat = jadwalLain.find(j =>
      splitDaftarKelas(j.nama_kelas).some(k => daftarKelasBaru.includes(k))
    );
    if (jadwalDuplikat) {
      tampilkanErrorEditHistori(
        `[DITOLAK] Nama kelas "${jadwalDuplikat.nama_kelas}" sudah dipakai pada ${jadwalDuplikat.tanggal} (${jadwalDuplikat.sesi} - ${jadwalDuplikat.ruang_lab}).`
      );
      return;
    }

    // Validasi bentrok lab fisik pada tanggal & sesi yang sama
    const sesiBentrokList = jadwalLain.filter(
      s => String(s.tanggal || '').slice(0, 10) === tanggalBaru && normalisasiTeks(s.sesi) === sesiBaru
    );

    const labDipakai = sesiBentrokList.find(s => normalisasiTeks(s.ruang_lab).toUpperCase() === labBaru.toUpperCase());
    if (labDipakai) {
      tampilkanErrorEditHistori(
        `[DITOLAK] ${labBaru} pada tanggal ${tanggalBaru} (${sesiBaru}) sudah digunakan oleh kelas "${labDipakai.nama_kelas}" (${labDipakai.jenis_tes}).`
      );
      return;
    }

    // Validasi aturan pasangan lab tidak boleh sama-sama 30 mahasiswa penuh
    const labLain = sesiBentrokList.find(s => normalisasiTeks(s.ruang_lab).toUpperCase() !== labBaru.toUpperCase());
    if (labLain && Number(labLain.jumlah_mhs) === 30 && Number(lama.jumlah_mhs) === 30) {
      tampilkanErrorEditHistori(
        `[DITOLAK] Aturan UPA Bahasa: Lab pasangan (${labLain.ruang_lab}) sudah berisi 30 mahasiswa penuh. ${labBaru} tidak boleh sama-sama 30 orang penuh di sesi yang sama!`
      );
      return;
    }

    stateEditHistori.payloadBaru = {
      jenis_tes: jenisBaru,
      nama_kelas: kelasBaru,
      tanggal: tanggalBaru,
      sesi: sesiBaru,
      ruang_lab: labBaru
    };

    const listEl = document.getElementById('listPerubahanEditHistori');
    if (listEl) {
      listEl.innerHTML = perubahan.map(p => `
        <div class="flex flex-col gap-0.5 pb-2 last:pb-0 border-b last:border-b-0 border-slate-200">
          <span class="font-bold text-slate-500 uppercase text-[10px]">${escapeHtml(p.label)}</span>
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="line-through text-rose-500 font-semibold">${escapeHtml(p.dari)}</span>
            <i class="ri-arrow-right-line text-slate-400"></i>
            <span class="text-emerald-700 font-extrabold">${escapeHtml(p.ke)}</span>
          </div>
        </div>
      `).join('');
    }

    const { modalKonfirmasi } = ensureModalEditHistori();
    modalKonfirmasi.classList.remove('hidden');
    modalKonfirmasi.classList.add('flex');
  } catch (err) {
    tampilkanErrorEditHistori('Gagal memeriksa bentrok jadwal: ' + err.message);
  } finally {
    if (btnSubmit) {
      btnSubmit.disabled = false;
      btnSubmit.innerHTML = originalHtml;
    }
  }
}

async function eksekusiSimpanEditHistori() {
  if (!stateEditHistori.jadwalLama || !stateEditHistori.payloadBaru || stateEditHistori.sedangMenyimpan) {
    return;
  }

  const lama = stateEditHistori.jadwalLama;
  const baru = stateEditHistori.payloadBaru;
  const btnYakin = document.getElementById('btnYakinSimpanEditHistori');
  const btnBatal = document.getElementById('btnBatalSimpanEditHistori');

  stateEditHistori.sedangMenyimpan = true;
  if (btnYakin) {
    btnYakin.disabled = true;
    btnYakin.innerHTML = '<span>Menyimpan...</span>';
  }
  if (btnBatal) btnBatal.disabled = true;

  try {
    const { data: updatedRows, error: errJadwal } = await window.supabaseClient
      .from('jadwal_log')
      .update({
        jenis_tes: baru.jenis_tes,
        nama_kelas: baru.nama_kelas,
        tanggal: baru.tanggal,
        sesi: baru.sesi,
        ruang_lab: baru.ruang_lab
      })
      .eq('id', lama.id)
      .select();

    if (errJadwal) throw errJadwal;
    if (!updatedRows || updatedRows.length === 0) {
      throw new Error('Tidak ada baris yang diperbarui. Periksa izin UPDATE (RLS policy) tabel jadwal_log di Supabase.');
    }

    // Sinkronkan nama_kelas di peserta_ujian bila nama kelas ikut diubah
    if (normalisasiTeks(lama.nama_kelas).toUpperCase() !== baru.nama_kelas) {
      const { error: errPeserta } = await window.supabaseClient
        .from('peserta_ujian')
        .update({ nama_kelas: baru.nama_kelas })
        .eq('jadwal_id', lama.id);

      if (errPeserta) {
        // Rollback nama_kelas di jadwal_log agar kedua tabel tetap sinkron
        await window.supabaseClient
          .from('jadwal_log')
          .update({ nama_kelas: lama.nama_kelas })
          .eq('id', lama.id);

        stateEditHistori.jadwalLama = {
          ...lama,
          jenis_tes: baru.jenis_tes,
          tanggal: baru.tanggal,
          sesi: baru.sesi,
          ruang_lab: baru.ruang_lab
        };
        await loadHistoriJadwalDariSupabase();
        throw new Error('Gagal memperbarui nama kelas peserta ujian (nama kelas dikembalikan; perubahan jadwal lain tersimpan): ' + errPeserta.message);
      }
    }

    let catatanRekap = '';
    try {
      const hasilRekap = await sinkronkanRekapSaatEditHistori(lama, baru);
      if (hasilRekap && hasilRekap.archived) {
        catatanRekap = '\n\nCatatan: Periode Rekap Jadwal untuk sesi ini sudah berstatus SELESAI (arsip), sehingga tampilan arsip tidak diubah otomatis.';
      } else if (hasilRekap && hasilRekap.errorMsg) {
        catatanRekap = `\n\nCatatan: Perubahan jadwal utama tersimpan, tetapi sinkron Rekap Jadwal gagal (${hasilRekap.errorMsg}).`;
      }
    } catch (rekapErr) {
      catatanRekap = `\n\nCatatan: Perubahan jadwal utama tersimpan, tetapi sinkron Rekap Jadwal gagal (${rekapErr.message}).`;
    }

    tutupModalEditHistori();
    await loadHistoriJadwalDariSupabase();
    alert('Perubahan jadwal berhasil disimpan!' + catatanRekap);
  } catch (err) {
    batalSimpanEditHistori();
    tampilkanErrorEditHistori('Gagal menyimpan perubahan: ' + err.message);
  } finally {
    stateEditHistori.sedangMenyimpan = false;
    if (btnYakin) {
      btnYakin.disabled = false;
      btnYakin.innerHTML = '<i class="ri-check-line text-sm"></i><span>Yakin, Simpan</span>';
    }
    if (btnBatal) btnBatal.disabled = false;
  }
}


/* ============================================================================
 * MODUL REKAP JADWAL (TOEFL & SSPECT) + MULTI-PERIODE + MATRIX PDF POLNES
 * (Skip REMEDIAL | Terpisah dari delete jadwal_log di modul hasil tes)
 * ============================================================================ */

const REKAP_JENIS_TES_SUPPORTED = ['TOEFL', 'SSPECT'];

const PRODI_REKAP_LABEL_MAP = {
  TRKBA: 'D-IV TEKNOLOGI REKAYASA KONSTRUKSI BANGUNAN AIR',
  TRKBG: 'D-IV TEKNOLOGI REKAYASA KONSTRUKSI BANGUNAN GEDUNG',
  RJJ: 'D-IV REKAYASA JALAN DAN JEMBATAN',
  UPW: 'D-IV USAHA PERJALANAN WISATA',
  PAR: 'D-III PARIWISATA',
  AKM: 'D-IV AKUNTANSI MANAJERIAL',
  AK: 'D-III AKUNTANSI',
  KPB: 'D-IV KEUANGAN PERBANKAN',
  MP: 'D-IV MANAJEMEN PEMASARAN',
  BD: 'D-IV BISNIS DIGITAL',
  KPNK: 'D-III KPNK',
  TEK: 'D-III TEKNIKA',
  NAU: 'D-III NAUTIKA',
  TIM: 'D-IV TEKNIK INFORMATIKA MULTIMEDIA',
  TI: 'D-III TEKNIK INFORMATIKA',
  TK: 'D-III TEKNIK KOMPUTER',
  TRK: 'D-IV TEKNOLOGI REKAYASA KOMPUTER',
  DPKS: 'D-IV DESAIN PRODUK KAYU DAN SERAT',
  ABG: 'D-IV ARSITEKTUR BANGUNAN GEDUNG',
  POK: 'D-III PETRO & OLEO',
  TKI: 'D-IV TEKNOLOGI KIMIA INDUSTRI',
  PPM: 'D-III PERAWATAN DAN PERBAIKAN MESIN',
  TAB: 'D-III TEKNIK ALAT BERAT',
  TMPP: 'D-IV TEKNIK MESIN PRODUKSI DAN PERAWATAN',
  TRPE: 'D-IV TEKNOLOGI REKAYASA PEMBANGKIT ENERGI'
};

let stateRekapJadwal = {
  jenisTes: 'TOEFL',
  periodeList: [],
  periodeDipilihId: null,
  itemList: [],
  missingJadwalLogs: [],
  viewMode: 'tabel', // 'tabel' | 'pdf'
  showSettings: false,
  sedangLoading: false,
  sedangMenyimpan: false,
  editingItemId: null,
  pdfObjectUrl: null,
  pdfDoc: null,
  countsByJenis: { TOEFL: 0, SSPECT: 0 }
};

function isJenisTesRekapSupported(jenisTes) {
  const j = normalisasiTeks(jenisTes).toUpperCase();
  if (!j || j.includes('REMEDIAL') || j.includes('REMIDI')) return false;
  return REKAP_JENIS_TES_SUPPORTED.includes(j);
}

function isTabelRekapBelumAdaError(err) {
  if (!err) return false;
  const code = String(err.code || '').toUpperCase();
  const msg = String(err.message || err.details || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    ((msg.includes('periode_jadwal') || msg.includes('rekap_jadwal_item')) &&
      (msg.includes('does not exist') || msg.includes('could not find the table') || msg.includes('relation')))
  );
}

function normalisasiTanggalIso(val) {
  const s = normalisasiTeks(val);
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : s;
}

function ekstrakWaktuDariSesi(sesiStr) {
  const s = normalisasiTeks(sesiStr);
  if (!s) return '-';
  const mKurung = s.match(/\(([^)]+)\)/);
  const inner = (mKurung ? mKurung[1] : s)
    .replace(/\bWITA\b|\bWIB\b|\bWIT\b/gi, '')
    .replace(/\s*[-–—]\s*/g, ' - ')
    .replace(/:/g, '.')
    .replace(/\s+/g, ' ')
    .trim();
  return inner || s;
}

function parseMenitMulaiWaktu(waktuStr) {
  const m = String(waktuStr || '').match(/(\d{1,2})[.:](\d{2})/);
  if (!m) return 9999;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function formatTanggalIndoUpper(tanggalStr) {
  const namaHari = ['MINGGU', 'SENIN', 'SELASA', 'RABU', 'KAMIS', 'JUMAT', 'SABTU'];
  const namaBulan = [
    '', 'JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI',
    'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'
  ];
  const iso = normalisasiTanggalIso(tanggalStr);
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) {
    return { hari: '-', tanggalPendek: normalisasiTeks(tanggalStr).toUpperCase() || '-', tahun: String(new Date().getFullYear()) };
  }
  const tahun = parseInt(m[1], 10);
  const bulan = parseInt(m[2], 10);
  const hariAngka = parseInt(m[3], 10);
  const dt = new Date(tahun, bulan - 1, hariAngka);
  return {
    hari: namaHari[dt.getDay()] || '-',
    tanggalPendek: `${hariAngka} ${namaBulan[bulan] || m[2]} ${tahun}`,
    tahun: String(tahun)
  };
}

function formatTanggalSuratIndo(tanggalStr) {
  const info = formatHariTanggalIndo(normalisasiTanggalIso(tanggalStr));
  return info.tanggal || normalisasiTeks(tanggalStr) || '-';
}

function normalisasiKodeLabRekap(ruangLab) {
  const u = normalisasiTeks(ruangLab).toUpperCase();
  if (u.includes('LAB B') || u === 'B') return 'LAB B';
  if (u.includes('LAB A') || u === 'A') return 'LAB A';
  return u || 'LAB A';
}

function ekstrakSuffixKelasTanpaKodeProdi(tokenKelas, entryProdi) {
  let clean = normalisasiTeks(tokenKelas).toUpperCase();
  if (!clean) return '';

  // Buang kode prodi di dalam tanda kurung, mis. "6A (TI)" -> "6A"
  clean = clean.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  // Buang penanda jenjang seperti D-III / D-IV / D3 / D4 agar tidak menyisakan token "D" / "III"
  clean = clean.replace(/\bD\s*[-]?\s*(?:III|IV|3|4)\b/gi, ' ').replace(/\s+/g, ' ').trim();

  if (entryProdi) {
    const tokensBuang = new Set([entryProdi.kode.toUpperCase()]);
    if (entryProdi.kode === 'KPB') tokensBuang.add('KP');
    if (entryProdi.kode === 'AKM') tokensBuang.add('AKMEN');
    if (entryProdi.kode === 'RJJ') tokensBuang.add('TRJJ');
    if (entryProdi.kode === 'TRKBA') tokensBuang.add('RKBA');
    if (entryProdi.kode === 'PAR') tokensBuang.add('PARIWISATA');
    tokensBuang.add('D3');
    tokensBuang.add('D4');

    const parts = clean.split(/[\s\-]+/).filter(Boolean);
    const filtered = parts.filter(p => !tokensBuang.has(p));
    clean = filtered.join(' ').trim();
  }

  return clean || normalisasiTeks(tokenKelas).toUpperCase();
}

function formatLabelKelasUntukRekapPdf(namaKelas, programStudi = '') {
  const kelasRaw = normalisasiTeks(namaKelas).toUpperCase();
  const prodiList = String(programStudi || '')
    .split(/\s*\/\s*/)
    .map(s => normalisasiTeks(s))
    .filter(Boolean);

  // Jika manual / S2 tanpa prodi D3/D4, tampilkan apa adanya
  const isS2 = /^S\s*2\b/i.test(kelasRaw) || prodiList.some(p => /^S\s*2\b/i.test(p));
  if (isS2) return kelasRaw;

  const entryProdi = prodiList.length === 1
    ? cariEntryProdiDariTeks(prodiList[0])
    : (prodiList.length === 0 ? cariEntryProdiDariTeks(kelasRaw) : null);

  if (!entryProdi) {
    if (prodiList.length > 1) return kelasRaw;
    return kelasRaw || '-';
  }

  let prefixProdi = PRODI_REKAP_LABEL_MAP[entryProdi.kode];
  if (entryProdi.kode === 'TL') {
    const j = deteksiJenjangDariTeks(prodiList[0] || '', kelasRaw) || 'D3';
    prefixProdi = `${j === 'D4' ? 'D-IV' : 'D-III'} TEKNIK LISTRIK`;
  }
  if (!prefixProdi) {
    const rawVal = (prodiList[0] || entryProdi.value || '').toUpperCase();
    prefixProdi = rawVal.replace(/^D4\s*-\s*/, 'D-IV ').replace(/^D3\s*-\s*/, 'D-III ');
  }

  const tokensKelas = splitDaftarKelas(kelasRaw);
  if (tokensKelas.length === 0) return prefixProdi;

  const suffixes = [...new Set(
    tokensKelas.map(tok => ekstrakSuffixKelasTanpaKodeProdi(tok, entryProdi)).filter(Boolean)
  )];

  return suffixes.length > 0 ? `${prefixProdi} ${suffixes.join(', ')}` : prefixProdi;
}

const DEFAULT_JABATAN_KUPA = 'KUPA. Bahasa';
const DEFAULT_NAMA_KUPA = 'Dwi Titi Maesaroh, S.Pd., M.Pd.';
const DEFAULT_NIP_KUPA = '19890117 202406 2 002';

function ekstrakTahunJadwal(items, fallbackTanggal) {
  const years = (items || [])
    .map(it => {
      const iso = normalisasiTanggalIso(it?.tanggal);
      const m = iso.match(/^(\d{4})-\d{2}-\d{2}$/);
      return m ? parseInt(m[1], 10) : null;
    })
    .filter(Boolean);

  if (years.length > 0) {
    const freq = {};
    years.forEach(y => { freq[y] = (freq[y] || 0) + 1; });
    return String(
      Object.keys(freq)
        .map(Number)
        .sort((a, b) => (freq[b] - freq[a]) || (b - a))[0]
    );
  }

  const isoFb = normalisasiTanggalIso(fallbackTanggal);
  const mFb = isoFb.match(/^(\d{4})-\d{2}-\d{2}$/);
  return mFb ? mFb[1] : String(new Date().getFullYear());
}

function sesuaikanTahunJadwal(teks, tahunTarget) {
  const s = normalisasiTeks(teks);
  if (!s || !tahunTarget) return s;
  // Hanya ubah tahun 2020-2099 agar nomor SK seperti NO.028/PL.7.KL/2012 tetap utuh
  return s.replace(/(^|[^/])\b(20(?:2\d|[3-9]\d))\b/g, `$1${tahunTarget}`);
}

function sesuaikanTahunJadwalMultiline(teks, tahunTarget) {
  const s = String(teks || '');
  if (!s || !tahunTarget) return s;
  return s.replace(/(^|[^/])\b(20(?:2\d|[3-9]\d))\b/g, `$1${tahunTarget}`);
}

function formatTanggalSuratSesuaiTahun(tanggalStr, tahunTarget) {
  const iso = normalisasiTanggalIso(tanggalStr);
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m && tahunTarget) {
    const maxHari = new Date(Number(tahunTarget), Number(m[2]), 0).getDate();
    const hariAman = String(Math.min(Number(m[3]), maxHari)).padStart(2, '0');
    return formatTanggalSuratIndo(`${tahunTarget}-${m[2]}-${hariAman}`);
  }
  return formatTanggalSuratIndo(tanggalStr);
}

function isPenandatanganLama(nama, nip) {
  const n = normalisasiTeks(nama).toLowerCase();
  const nipDigits = String(nip || '').replace(/\D+/g, '');
  return n.includes('sektalonir') || n.includes('oscarini') || nipDigits === '197802122003122002';
}

function ambilPenandatanganAktif(periode = {}) {
  const jabatan = normalisasiTeks(periode.jabatan_penandatangan) || DEFAULT_JABATAN_KUPA;
  const namaRaw = normalisasiTeks(periode.nama_penandatangan);
  const nipRaw = normalisasiTeks(periode.nip_penandatangan).replace(/^NIP\.?\s*/i, '');
  const lama = isPenandatanganLama(namaRaw, nipRaw);
  const nama = (!namaRaw || lama) ? DEFAULT_NAMA_KUPA : namaRaw;
  const nip = (!nipRaw || lama) ? (nama === DEFAULT_NAMA_KUPA ? DEFAULT_NIP_KUPA : '') : nipRaw;
  return { jabatan, nama, nip };
}

function defaultMetaPeriodeJadwal(jenisTes, urutanPeriode = 1, items = []) {
  const j = String(jenisTes || 'TOEFL').toUpperCase();
  const tahun = ekstrakTahunJadwal(items, null);
  const todayIso = new Date().toISOString().split('T')[0];
  const mToday = todayIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const maxHari = mToday ? new Date(Number(tahun), Number(mToday[2]), 0).getDate() : 28;
  const today = mToday
    ? `${tahun}-${mToday[2]}-${String(Math.min(Number(mToday[3]), maxHari)).padStart(2, '0')}`
    : todayIso;

  if (j === 'SSPECT') {
    return {
      jenis_tes: 'SSPECT',
      nama_periode: `Periode SSPECT ${tahun} (${urutanPeriode})`,
      status: 'AKTIF',
      judul_pemberitahuan: `PEMBERITAHUAN TES SSPECT POLNES ${tahun}`,
      judul_tabel: `JADWAL TEST SSPECT POLNES ${tahun}`,
      nomor_sk: 'NO.028/PL.7.KL/2012',
      teks_pengantar:
        `DIINFORMASIKAN KEPADA SELURUH MAHASISWA POLITEKNIK NEGERI SAMARINDA BAHWA UPA. BAHASA MENYELENGGARAKAN TES SSPECT SEBAGAI BAGIAN DARI PENILAIAN DAN PEMETAAN KOMPETENSI BAHASA INGGRIS MAHASISWA.\n\n` +
        `BERIKUT ADALAH JADWAL PELAKSANAAN TES SSPECT BAGI SELURUH KELAS YANG TERDAFTAR PADA PERIODE INI.`,
      catatan_bawah:
        `* Mahasiswa/i WAJIB membawa Kartu Mahasiswa ke dalam ruangan tes.\n` +
        `* SSPECT dilaksanakan secara CBT, maka harap datang 15 menit sebelum tes dilaksanakan.\n` +
        `* Jadwal dapat berubah apabila kondisi di Politeknik Negeri Samarinda tidak memungkinkan diadakan SSPECT.\n` +
        `* Mohon meminta izin kepada dosen yang mengajar pada hari diadakan SSPECT seminggu sebelumnya.\n` +
        `* Bila ada kelas yang belum ada di jadwal, dapat menghubungi UPA. Bahasa sesegera mungkin.`,
      kota_surat: 'Samarinda',
      tanggal_surat: today,
      jabatan_penandatangan: DEFAULT_JABATAN_KUPA,
      nama_penandatangan: DEFAULT_NAMA_KUPA,
      nip_penandatangan: DEFAULT_NIP_KUPA
    };
  }

  return {
    jenis_tes: 'TOEFL',
    nama_periode: `Periode TOEFL ${tahun} (${urutanPeriode})`,
    status: 'AKTIF',
    judul_pemberitahuan: `PEMBERITAHUAN TES TOEFL POLNES ${tahun}`,
    judul_tabel: `JADWAL TEST TOEFL POLNES ${tahun}`,
    nomor_sk: 'NO.028/PL.7.KL/2012',
    teks_pengantar:
      `DIINFORMASIKAN KEPADA SELURUH MAHASISWA POLITEKNIK NEGERI SAMARINDA BAHWA BERDASARKAN SURAT KEPUTUSAN DIREKTUR POLITEKNIK NEGERI SAMARINDA NO.028/PL.7.KL/2012 TENTANG KEWAJIBAN MAHASISWA MEMILIKI KOMPETENSI BAHASA INGGRIS DENGAN INDIKATOR SKOR TOEFL. TARGET NILAI TOEFL MAHASISWA RATA-RATA 450, SEDANGKAN SYARAT UNTUK MENGIKUTI WISUDA BAGI MAHASISWA PROGRAM D3 ADALAH 400, BAGI MAHASISWA PROGRAM SARJANA SAINS TERAPAN (SST) ADALAH 430, SEDANGKAN UNTUK MAHASISWA MAGISTER TERAPAN S2 ADALAH 475. MAHASISWA TINGKAT AKHIR AKAN MENDAPATKAN TIGA KALI KESEMPATAN MENGIKUTI TOEFL TANPA DIPUNGUT BAYARAN SEHINGGA DIHARAPKAN MAHASISWA TINGKAT AKHIR MEMPERSIAPKAN DIRI DALAM MENGIKUTI TES TOEFL PREDICTION INI.\n\n` +
      `BERKAITAN DENGAN HAL TERSEBUT MAKA POLITEKNIK NEGERI SAMARINDA MELALUI UPA. BAHASA MENYELENGGARAKAN TES TOEFL YANG WAJIB DIIKUTI OLEH SELURUH MAHASISWA POLITEKNIK NEGERI SAMARINDA. BERIKUT ADALAH JADWAL TOEFL UNTUK MAHASISWA SEMESTER AKHIR DIPLOMA III DAN IV, MAHASISWA SEMESTER EMPAT DIPLOMA IV, DAN MAHASISWA SEMESTER ENAM DIPLOMA IV SERTA MAHASISWA TINGKAT AKHIR MAGISTER TERAPAN S2.`,
    catatan_bawah:
      `* Mahasiswa/i WAJIB membawa Kartu Mahasiswa ke dalam ruangan tes.\n` +
      `* TOEFL dilaksanakan secara CBT, maka harap datang 15 menit sebelum tes dilaksanakan.\n` +
      `* Jadwal dapat berubah apabila kondisi di Politeknik Negeri Samarinda tidak memungkinkan diadakan TOEFL.\n` +
      `* Mohon meminta izin kepada dosen yang mengajar pada hari diadakan TOEFL seminggu sebelumnya.\n` +
      `* Bila ada kelas yang belum ada di jadwal, dapat menghubungi UPA. Bahasa sesegera mungkin.`,
    kota_surat: 'Samarinda',
    tanggal_surat: today,
    jabatan_penandatangan: DEFAULT_JABATAN_KUPA,
    nama_penandatangan: DEFAULT_NAMA_KUPA,
    nip_penandatangan: DEFAULT_NIP_KUPA
  };
}

async function fetchPeriodeListRekap(jenisTes) {
  const { data, error } = await window.supabaseClient
    .from('periode_jadwal')
    .select('*')
    .eq('jenis_tes', jenisTes)
    .order('id', { ascending: false });

  if (error) throw error;
  return data || [];
}

async function getOrCreatePeriodeAktif(jenisTes) {
  const j = normalisasiTeks(jenisTes).toUpperCase();
  if (!isJenisTesRekapSupported(j)) return null;

  const list = await fetchPeriodeListRekap(j);
  const aktif = list.find(p => p.status === 'AKTIF');
  if (aktif) return aktif;

  const payload = defaultMetaPeriodeJadwal(j, list.length + 1);
  const { data, error } = await window.supabaseClient
    .from('periode_jadwal')
    .insert([payload])
    .select()
    .single();

  if (error) {
    // Antisipasi race condition dari unique index periode aktif
    if (String(error.code || '') === '23505') {
      const retry = await fetchPeriodeListRekap(j);
      return retry.find(p => p.status === 'AKTIF') || null;
    }
    throw error;
  }
  return data;
}

async function sinkronkanRekapSaatKunciSesi({
  jadwalId,
  jenisTes,
  tanggal,
  sesi,
  ruangLab,
  namaKelas,
  jumlahMhs,
  mahasiswaTerpilih
}) {
  if (!isJenisTesRekapSupported(jenisTes)) {
    return { skipped: true };
  }

  try {
    const periodeAktif = await getOrCreatePeriodeAktif(jenisTes);
    if (!periodeAktif) return { skipped: true };

    const prodiGabung = [...new Set(
      (mahasiswaTerpilih || []).map(m => normalisasiTeks(m.program_studi)).filter(Boolean)
    )].join(' / ');

    const payload = {
      periode_id: periodeAktif.id,
      jadwal_id: jadwalId,
      jenis_tes: normalisasiTeks(jenisTes).toUpperCase(),
      tanggal: normalisasiTanggalIso(tanggal),
      sesi: normalisasiTeks(sesi),
      waktu: ekstrakWaktuDariSesi(sesi),
      ruang_lab: normalisasiTeks(ruangLab),
      nama_kelas: normalisasiTeks(namaKelas).toUpperCase(),
      program_studi: prodiGabung,
      label_kelas_pdf: formatLabelKelasUntukRekapPdf(namaKelas, prodiGabung),
      jumlah_mhs: Number(jumlahMhs) || 0,
      is_manual: false,
      updated_at: new Date().toISOString()
    };

    const { error } = await window.supabaseClient
      .from('rekap_jadwal_item')
      .insert([payload]);

    if (error && String(error.code || '') !== '23505') throw error;
    return { ok: true, periodeId: periodeAktif.id };
  } catch (err) {
    if (isTabelRekapBelumAdaError(err)) return { tableMissing: true };
    return { errorMsg: err.message };
  }
}

async function sinkronkanRekapSaatEditHistori(lama, baru) {
  try {
    const { data: existingRows, error: errFind } = await window.supabaseClient
      .from('rekap_jadwal_item')
      .select('*')
      .eq('jadwal_id', lama.id)
      .limit(1);

    if (errFind) {
      if (isTabelRekapBelumAdaError(errFind)) return { tableMissing: true };
      throw errFind;
    }

    const existing = existingRows && existingRows[0] ? existingRows[0] : null;
    const jenisBaruValid = isJenisTesRekapSupported(baru.jenis_tes);

    if (existing) {
      const { data: periodeRow } = await window.supabaseClient
        .from('periode_jadwal')
        .select('id, status')
        .eq('id', existing.periode_id)
        .single();

      if (periodeRow && periodeRow.status === 'SELESAI') {
        return { archived: true };
      }

      if (!jenisBaruValid) {
        const { error: errDel } = await window.supabaseClient
          .from('rekap_jadwal_item')
          .delete()
          .eq('id', existing.id);
        if (errDel) throw errDel;
        return { deletedBecauseUnsupported: true };
      }

      const kelasBerubah = normalisasiTeks(lama.nama_kelas).toUpperCase() !== normalisasiTeks(baru.nama_kelas).toUpperCase();
      const sesiBerubah = normalisasiTeks(lama.sesi) !== normalisasiTeks(baru.sesi);
      const jenisBerubah = normalisasiTeks(lama.jenis_tes).toUpperCase() !== normalisasiTeks(baru.jenis_tes).toUpperCase();

      let targetPeriodeId = existing.periode_id;
      if (jenisBerubah) {
        const pBaru = await getOrCreatePeriodeAktif(baru.jenis_tes);
        if (pBaru) targetPeriodeId = pBaru.id;
      }

      const updatePayload = {
        periode_id: targetPeriodeId,
        jenis_tes: normalisasiTeks(baru.jenis_tes).toUpperCase(),
        tanggal: normalisasiTanggalIso(baru.tanggal),
        sesi: normalisasiTeks(baru.sesi),
        waktu: sesiBerubah ? ekstrakWaktuDariSesi(baru.sesi) : existing.waktu,
        ruang_lab: normalisasiTeks(baru.ruang_lab),
        nama_kelas: normalisasiTeks(baru.nama_kelas).toUpperCase(),
        label_kelas_pdf: kelasBerubah
          ? formatLabelKelasUntukRekapPdf(baru.nama_kelas, existing.program_studi)
          : existing.label_kelas_pdf,
        updated_at: new Date().toISOString()
      };

      const { error: errUpd } = await window.supabaseClient
        .from('rekap_jadwal_item')
        .update(updatePayload)
        .eq('id', existing.id);

      if (errUpd) throw errUpd;
      return { ok: true, updated: true };
    }

    // Jika sebelumnya tidak masuk rekap (mis. diubah dari REMEDIAL -> TOEFL/SSPECT)
    if (!isJenisTesRekapSupported(lama.jenis_tes) && jenisBaruValid) {
      const { data: pesertaRows } = await window.supabaseClient
        .from('peserta_ujian')
        .select('program_studi')
        .eq('jadwal_id', lama.id);

      const prodiGabung = [...new Set(
        (pesertaRows || []).map(p => normalisasiTeks(p.program_studi)).filter(Boolean)
      )].join(' / ');

      const pBaru = await getOrCreatePeriodeAktif(baru.jenis_tes);
      if (pBaru) {
        const { error: errIns } = await window.supabaseClient
          .from('rekap_jadwal_item')
          .insert([{
            periode_id: pBaru.id,
            jadwal_id: lama.id,
            jenis_tes: normalisasiTeks(baru.jenis_tes).toUpperCase(),
            tanggal: normalisasiTanggalIso(baru.tanggal),
            sesi: normalisasiTeks(baru.sesi),
            waktu: ekstrakWaktuDariSesi(baru.sesi),
            ruang_lab: normalisasiTeks(baru.ruang_lab),
            nama_kelas: normalisasiTeks(baru.nama_kelas).toUpperCase(),
            program_studi: prodiGabung,
            label_kelas_pdf: formatLabelKelasUntukRekapPdf(baru.nama_kelas, prodiGabung),
            jumlah_mhs: Number(lama.jumlah_mhs) || 0,
            is_manual: false,
            updated_at: new Date().toISOString()
          }]);
        if (errIns && String(errIns.code || '') !== '23505') throw errIns;
      }
      return { ok: true, inserted: true };
    }

    return { skipped: true };
  } catch (err) {
    if (isTabelRekapBelumAdaError(err)) return { tableMissing: true };
    return { errorMsg: err.message };
  }
}

async function hapusItemRekapSaatHapusHistori(jadwalId) {
  try {
    const { data: existingRows, error: errFind } = await window.supabaseClient
      .from('rekap_jadwal_item')
      .select('id, periode_id')
      .eq('jadwal_id', jadwalId)
      .limit(1);

    if (errFind || !existingRows || existingRows.length === 0) return;

    const item = existingRows[0];
    const { data: periodeRow } = await window.supabaseClient
      .from('periode_jadwal')
      .select('status')
      .eq('id', item.periode_id)
      .single();

    if (periodeRow && periodeRow.status === 'AKTIF') {
      await window.supabaseClient
        .from('rekap_jadwal_item')
        .delete()
        .eq('id', item.id);
    }
  } catch (_) {}
}

async function cekJadwalLogBelumMasukRekap(jenisTes) {
  const jTarget = normalisasiTeks(jenisTes).toUpperCase();
  const [semuaJadwal, semuaItem] = await Promise.all([
    fetchSemuaBarisSupabase('jadwal_log', '*', 'id', true),
    fetchSemuaBarisSupabase('rekap_jadwal_item', 'jadwal_id', 'id', true)
  ]);

  const syncedIds = new Set(
    (semuaItem || [])
      .filter(i => i.jadwal_id !== null && i.jadwal_id !== undefined)
      .map(i => Number(i.jadwal_id))
  );

  return (semuaJadwal || []).filter(j => {
    const jt = normalisasiTeks(j.jenis_tes).toUpperCase();
    return jt === jTarget && !syncedIds.has(Number(j.id));
  });
}

async function tarikJadwalLogKePeriodeAktif() {
  const missing = stateRekapJadwal.missingJadwalLogs || [];
  if (missing.length === 0) return;

  const periodeAktif = stateRekapJadwal.periodeList.find(p => p.status === 'AKTIF');
  if (!periodeAktif) {
    alert('Tidak ada periode AKTIF untuk menerima jadwal lama.');
    return;
  }

  if (!confirm(`Tarik ${missing.length} jadwal terkunci dari Histori ke "${periodeAktif.nama_periode}"?`)) {
    return;
  }

  try {
    const jadwalIds = missing.map(j => j.id);
    const prodiMapByJadwal = new Map();

    for (const chunk of potongArrayChunk(jadwalIds)) {
      const { data: pesertaRows } = await window.supabaseClient
        .from('peserta_ujian')
        .select('jadwal_id, program_studi')
        .in('jadwal_id', chunk);

      (pesertaRows || []).forEach(p => {
        const jId = Number(p.jadwal_id);
        const prodi = normalisasiTeks(p.program_studi);
        if (!prodi) return;
        if (!prodiMapByJadwal.has(jId)) prodiMapByJadwal.set(jId, new Set());
        prodiMapByJadwal.get(jId).add(prodi);
      });
    }

    const payloads = missing.map(j => {
      const prodiSet = prodiMapByJadwal.get(Number(j.id));
      const prodiGabung = prodiSet ? [...prodiSet].join(' / ') : '';
      return {
        periode_id: periodeAktif.id,
        jadwal_id: j.id,
        jenis_tes: normalisasiTeks(j.jenis_tes).toUpperCase(),
        tanggal: normalisasiTanggalIso(j.tanggal),
        sesi: normalisasiTeks(j.sesi),
        waktu: ekstrakWaktuDariSesi(j.sesi),
        ruang_lab: normalisasiTeks(j.ruang_lab),
        nama_kelas: normalisasiTeks(j.nama_kelas).toUpperCase(),
        program_studi: prodiGabung,
        label_kelas_pdf: formatLabelKelasUntukRekapPdf(j.nama_kelas, prodiGabung),
        jumlah_mhs: Number(j.jumlah_mhs) || 0,
        is_manual: false,
        updated_at: new Date().toISOString()
      };
    });

    const { error } = await window.supabaseClient
      .from('rekap_jadwal_item')
      .insert(payloads);

    if (error) throw error;

    alert(`Berhasil menarik ${payloads.length} jadwal ke "${periodeAktif.nama_periode}".`);
    await muatDataRekapJadwal(false);
  } catch (err) {
    alert('Gagal menarik jadwal lama: ' + err.message);
  }
}

/* ============================================================================
 * INJEKSI TOMBOL & PEMBENTUKAN MODAL REKAP JADWAL
 * ============================================================================ */

function ensureTombolRekapDiHistori() {
  if (document.getElementById('btnBukaRekapJadwal')) return;

  const headings = Array.from(document.querySelectorAll('h3'));
  const targetH3 = headings.find(h =>
    normalisasiTeks(h.textContent).toUpperCase().includes('HISTORI JADWAL SESI UJIAN TERKUNCI')
  );
  if (!targetH3 || !targetH3.parentElement) return;

  const headerDiv = targetH3.parentElement;
  if (!headerDiv.dataset.rekapWrapped) {
    const titleWrap = document.createElement('div');
    while (headerDiv.firstChild) {
      titleWrap.appendChild(headerDiv.firstChild);
    }
    headerDiv.appendChild(titleWrap);
    headerDiv.classList.add('flex', 'flex-col', 'sm:flex-row', 'sm:items-center', 'justify-between', 'gap-3');
    headerDiv.dataset.rekapWrapped = 'true';
  }

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'btnBukaRekapJadwal';
  btn.setAttribute('onclick', 'bukaModalRekapJadwal()');
  btn.className = 'px-4 py-2.5 bg-polnes-main hover:bg-emerald-600 text-white rounded-xl text-xs font-extrabold transition-all shadow-sm flex items-center justify-center gap-2 shrink-0';
  btn.innerHTML = '<i class="ri-calendar-todo-line text-base"></i><span>Rekap Jadwal &amp; PDF</span>';
  headerDiv.appendChild(btn);
}

function ensureModalRekapJadwal() {
  let modal = document.getElementById('modalRekapJadwal');
  let modalItem = document.getElementById('modalFormItemRekap');
  let modalTutup = document.getElementById('modalTutupPeriodeRekap');

  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'modalRekapJadwal';
    modal.className = 'hidden fixed inset-0 bg-slate-900/60 backdrop-blur-sm items-center justify-center p-3 sm:p-5';
    modal.style.zIndex = '950';
    modal.innerHTML = `
      <div class="bg-white rounded-2xl w-full max-w-6xl h-[92vh] flex flex-col shadow-2xl overflow-hidden border border-slate-200">
        <!-- Header Modal -->
        <div class="px-5 py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-10 h-10 rounded-xl bg-polnes-main text-white flex items-center justify-center text-xl shrink-0">
              <i class="ri-calendar-todo-line"></i>
            </div>
            <div class="min-w-0">
              <h3 class="text-sm sm:text-base font-extrabold text-slate-900 leading-tight">Rekap Jadwal Tes &amp; Cetak PDF (TOEFL &amp; SSPECT)</h3>
              <p class="text-[11px] text-slate-500 mt-0.5 truncate">Tersimpan aman per periode (tidak terhapus saat nilai dicocokkan di modul hasil tes)</p>
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <div class="flex items-center bg-slate-200/80 p-1 rounded-xl gap-1">
              <button type="button" id="tabRekapTOEFL" onclick="gantiTabRekapJenisTes('TOEFL')" class="px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-all">TOEFL</button>
              <button type="button" id="tabRekapSSPECT" onclick="gantiTabRekapJenisTes('SSPECT')" class="px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-all">SSPECT</button>
            </div>
            <button type="button" onclick="tutupModalRekapJadwal()" class="w-9 h-9 rounded-xl bg-slate-200 hover:bg-rose-500 hover:text-white text-slate-600 flex items-center justify-center transition-all" aria-label="Tutup">
              <i class="ri-close-line text-lg"></i>
            </button>
          </div>
        </div>

        <!-- Toolbar Periode & Aksi -->
        <div class="px-5 py-3 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div class="flex flex-wrap items-center gap-2 min-w-0">
            <label for="selectPeriodeRekap" class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Periode:</label>
            <select id="selectPeriodeRekap" onchange="gantiPeriodeRekap(this.value)" class="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-800 bg-slate-50 max-w-xs outline-none focus:border-polnes-main"></select>
            <span id="badgeStatusPeriodeRekap" class="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase">-</span>
          </div>

          <div id="toolbarAksiPeriodeRekap" class="flex flex-wrap items-center gap-2"></div>
        </div>

        <!-- Banner Jadwal Lama / Peringatan -->
        <div id="bannerInfoRekapJadwal" class="hidden px-5 py-2.5 border-b border-amber-200 bg-amber-50 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-800 shrink-0"></div>

        <!-- Panel Pengaturan Surat (Collapsible) -->
        <div id="panelPengaturanSuratRekap" class="hidden px-5 py-4 border-b border-slate-200 bg-slate-50/90 max-h-72 overflow-y-auto shrink-0">
          <form id="formPengaturanSuratRekap" onsubmit="simpanPengaturanPeriodeRekap(event)" class="space-y-3">
            <div class="flex items-center justify-between">
              <h4 class="text-xs font-extrabold uppercase tracking-wider text-slate-700">Pengaturan Kop, Teks Pemberitahuan &amp; Penandatangan</h4>
              <button type="button" onclick="togglePanelPengaturanRekap()" class="text-xs font-bold text-slate-500 hover:text-slate-700">Tutup</button>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Nama Periode</label>
                <input id="rekSetNamaPeriode" type="text" required class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold bg-white">
              </div>
              <div>
                <label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Judul Pemberitahuan</label>
                <input id="rekSetJudulPemberitahuan" type="text" required class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold bg-white">
              </div>
              <div>
                <label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Judul Tabel Jadwal</label>
                <input id="rekSetJudulTabel" type="text" required class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold bg-white">
              </div>
            </div>
            <div>
              <label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Teks Pengantar (Pisahkan paragraf dengan 1 baris kosong)</label>
              <textarea id="rekSetTeksPengantar" rows="3" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white leading-relaxed"></textarea>
            </div>
            <div>
              <label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Catatan Bawah (1 baris per poin)</label>
              <textarea id="rekSetCatatanBawah" rows="3" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white leading-relaxed"></textarea>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
              <div>
                <label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Kota Surat</label>
                <input id="rekSetKota" type="text" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white">
              </div>
              <div>
                <label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Tanggal Surat</label>
                <input id="rekSetTanggalSurat" type="date" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white">
              </div>
              <div>
                <label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Jabatan TTD</label>
                <input id="rekSetJabatan" type="text" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white">
              </div>
              <div>
                <label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Nama Penandatangan</label>
                <input id="rekSetNamaTTD" type="text" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white">
              </div>
              <div>
                <label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">NIP Penandatangan</label>
                <input id="rekSetNipTTD" type="text" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white">
              </div>
            </div>
            <div class="flex justify-end gap-2 pt-1">
              <button type="submit" id="btnSimpanPengaturanRekap" class="px-4 py-1.5 rounded-lg bg-polnes-main hover:bg-emerald-600 text-white text-xs font-extrabold inline-flex items-center gap-1">
                <i class="ri-save-line"></i> Simpan Pengaturan Surat
              </button>
            </div>
          </form>
        </div>

        <!-- Bar Toggle Tampilan Matriks vs PDF -->
        <div class="px-5 py-2.5 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
          <div class="flex items-center gap-1.5">
            <button type="button" id="btnViewTabelRekap" onclick="gantiViewModeRekap('tabel')" class="px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1">
              <i class="ri-table-line"></i> Tabel Matriks
            </button>
            <button type="button" id="btnViewPdfRekap" onclick="gantiViewModeRekap('pdf')" class="px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1">
              <i class="ri-file-pdf-line"></i> Pratinjau PDF
            </button>
          </div>
          <span id="ringkasanStatRekap" class="text-[11px] font-bold text-slate-600">0 Hari • 0 Kelas • 0 Mahasiswa</span>
        </div>

        <!-- Konten Utama -->
        <div id="kontenRekapJadwal" class="flex-1 overflow-auto bg-slate-100 p-4"></div>

        <!-- Footer -->
        <div class="px-5 py-3 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 shrink-0">
          <p class="text-[11px] text-slate-500">
            Mengunduh PDF <strong>tidak menghapus atau mereset</strong> data periode. Gunakan tombol <strong>Tutup Periode &amp; Mulai Baru</strong> bila jadwal periode ini sudah final.
          </p>
          <div class="flex items-center gap-2">
            <button type="button" onclick="cetakPdfRekapJadwal()" class="px-3.5 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold flex items-center gap-1.5">
              <i class="ri-printer-line"></i> Cetak
            </button>
            <button type="button" onclick="unduhPdfRekapJadwal()" class="px-4 py-2 rounded-xl bg-polnes-dark hover:bg-green-800 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm">
              <i class="ri-download-line"></i> Unduh PDF
            </button>
            <button type="button" onclick="tutupModalRekapJadwal()" class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold">
              Tutup
            </button>
          </div>
        </div>
      </div>
    `;
    modal.addEventListener('click', (ev) => {
      if (ev.target === modal && !stateRekapJadwal.sedangMenyimpan) tutupModalRekapJadwal();
    });
    document.body.appendChild(modal);
  }

  if (!modalItem) {
    modalItem = document.createElement('div');
    modalItem.id = 'modalFormItemRekap';
    modalItem.className = 'hidden fixed inset-0 bg-slate-900/60 backdrop-blur-sm items-center justify-center p-4';
    modalItem.style.zIndex = '1020';
    modalItem.innerHTML = `
      <div class="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
        <div class="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h4 id="judulModalFormItemRekap" class="text-sm font-extrabold text-slate-900">Tambah Jadwal Manual (Mis. S2)</h4>
          <button type="button" onclick="tutupModalFormItemRekap()" class="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center">
            <i class="ri-close-line"></i>
          </button>
        </div>
        <form id="formItemRekap" onsubmit="simpanFormItemRekap(event)" class="p-5 space-y-3.5">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-[11px] font-bold uppercase text-slate-600 mb-1">Tanggal *</label>
              <input type="date" id="itemRekapTanggal" required class="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold">
            </div>
            <div>
              <label class="block text-[11px] font-bold uppercase text-slate-600 mb-1">Waktu Tampil *</label>
              <input type="text" id="itemRekapWaktu" required placeholder="08.00 - 10.00 atau 10.30 - 12.30" class="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold">
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-[11px] font-bold uppercase text-slate-600 mb-1">Ruang Lab *</label>
              <select id="itemRekapLab" required class="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white">
                <option value="Lab A">Lab A</option>
                <option value="Lab B">Lab B</option>
              </select>
            </div>
            <div>
              <label class="block text-[11px] font-bold uppercase text-slate-600 mb-1">Jumlah Mhs</label>
              <input type="number" id="itemRekapJumlah" min="0" value="0" class="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold">
            </div>
          </div>
          <div>
            <label class="block text-[11px] font-bold uppercase text-slate-600 mb-1">Label Kelas di PDF Rekap *</label>
            <input type="text" id="itemRekapLabelPdf" required placeholder="Contoh: S2 PEMASARAN, INOVASI, DAN TEKNOLOGI" class="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold uppercase">
            <p class="text-[10px] text-slate-400 mt-1">Mengubah label ini hanya memengaruhi PDF Rekap Jadwal (tidak mengubah tabel jadwal_log).</p>
          </div>
          <div class="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onclick="tutupModalFormItemRekap()" class="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold">Batal</button>
            <button type="submit" id="btnSimpanItemRekap" class="px-5 py-2 rounded-xl bg-polnes-main hover:bg-emerald-600 text-white text-xs font-extrabold">Simpan</button>
          </div>
        </form>
      </div>
    `;
    modalItem.addEventListener('click', (ev) => {
      if (ev.target === modalItem && !stateRekapJadwal.sedangMenyimpan) tutupModalFormItemRekap();
    });
    document.body.appendChild(modalItem);
  }

  if (!modalTutup) {
    modalTutup = document.createElement('div');
    modalTutup.id = 'modalTutupPeriodeRekap';
    modalTutup.className = 'hidden fixed inset-0 bg-slate-900/60 backdrop-blur-sm items-center justify-center p-4';
    modalTutup.style.zIndex = '1030';
    modalTutup.innerHTML = `
      <div class="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden">
        <div class="p-6 space-y-4">
          <div class="flex items-start gap-3">
            <div class="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center text-xl shrink-0">
              <i class="ri-archive-line"></i>
            </div>
            <div>
              <h4 class="text-sm sm:text-base font-extrabold text-slate-900">Tutup Periode &amp; Mulai Periode Baru</h4>
              <p class="text-xs text-slate-500 mt-1 leading-relaxed">
                Periode ini akan diarsipkan dengan status <strong>SELESAI</strong> (tetap bisa dilihat &amp; diunduh kapan saja). Tidak ada data yang dihapus.
              </p>
            </div>
          </div>

          <div id="ringkasanTutupPeriodeRekap" class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5 text-slate-700"></div>

          <div id="peringatanAntreanTutupPeriode" class="hidden p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold"></div>

          <div>
            <label for="inputNamaPeriodeBaruRekap" class="block text-[11px] font-bold uppercase text-slate-600 mb-1">Nama Periode Baru *</label>
            <input type="text" id="inputNamaPeriodeBaruRekap" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold">
          </div>

          <label class="flex items-start gap-2 text-xs text-slate-700 cursor-pointer select-none">
            <input type="checkbox" id="cbKonfirmasiTutupPeriode" onchange="toggleBtnKonfirmasiTutupPeriode()" class="mt-0.5 rounded text-polnes-main">
            <span>Saya yakin ingin mengarsipkan periode ini dan memulai periode baru yang kosong.</span>
          </label>

          <div class="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onclick="tutupModalTutupPeriodeRekap()" class="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold">Batal</button>
            <button type="button" id="btnKonfirmasiTutupPeriode" onclick="eksekusiTutupPeriodeRekap()" disabled class="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-extrabold">
              Arsipkan &amp; Mulai Baru
            </button>
          </div>
        </div>
      </div>
    `;
    modalTutup.addEventListener('click', (ev) => {
      if (ev.target === modalTutup && !stateRekapJadwal.sedangMenyimpan) tutupModalTutupPeriodeRekap();
    });
    document.body.appendChild(modalTutup);
  }

  if (!window.__listenerEscRekapTerpasang) {
    document.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape' || stateRekapJadwal.sedangMenyimpan) return;
      const mTutup = document.getElementById('modalTutupPeriodeRekap');
      const mItem = document.getElementById('modalFormItemRekap');
      const mRekap = document.getElementById('modalRekapJadwal');
      if (mTutup && !mTutup.classList.contains('hidden')) tutupModalTutupPeriodeRekap();
      else if (mItem && !mItem.classList.contains('hidden')) tutupModalFormItemRekap();
      else if (mRekap && !mRekap.classList.contains('hidden')) tutupModalRekapJadwal();
    });
    window.__listenerEscRekapTerpasang = true;
  }

  return { modal, modalItem, modalTutup };
}

async function bukaModalRekapJadwal(jenisTesDefault = '') {
  const { modal } = ensureModalRekapJadwal();
  if (jenisTesDefault && isJenisTesRekapSupported(jenisTesDefault)) {
    stateRekapJadwal.jenisTes = normalisasiTeks(jenisTesDefault).toUpperCase();
  }
  stateRekapJadwal.showSettings = false;
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  document.body.classList.add('overflow-hidden');

  await muatDataRekapJadwal(true);
}

function tutupModalRekapJadwal() {
  const modal = document.getElementById('modalRekapJadwal');
  const mItem = document.getElementById('modalFormItemRekap');
  const mTutup = document.getElementById('modalTutupPeriodeRekap');
  if (mTutup) { mTutup.classList.add('hidden'); mTutup.classList.remove('flex'); }
  if (mItem) { mItem.classList.add('hidden'); mItem.classList.remove('flex'); }
  if (modal) { modal.classList.add('hidden'); modal.classList.remove('flex'); }
  document.body.classList.remove('overflow-hidden');
  if (stateRekapJadwal.pdfObjectUrl) {
    URL.revokeObjectURL(stateRekapJadwal.pdfObjectUrl);
    stateRekapJadwal.pdfObjectUrl = null;
  }
  stateRekapJadwal.pdfDoc = null;
}

async function gantiTabRekapJenisTes(jenisTes) {
  if (!isJenisTesRekapSupported(jenisTes) || stateRekapJadwal.jenisTes === jenisTes) return;
  stateRekapJadwal.jenisTes = jenisTes;
  stateRekapJadwal.showSettings = false;
  await muatDataRekapJadwal(true);
}

async function gantiPeriodeRekap(periodeId) {
  stateRekapJadwal.periodeDipilihId = Number(periodeId);
  stateRekapJadwal.showSettings = false;
  await muatItemPeriodeDipilih();
  renderModalRekapJadwal();
}

function gantiViewModeRekap(mode) {
  stateRekapJadwal.viewMode = mode === 'pdf' ? 'pdf' : 'tabel';
  renderModalRekapJadwal();
}

function togglePanelPengaturanRekap() {
  stateRekapJadwal.showSettings = !stateRekapJadwal.showSettings;
  const panel = document.getElementById('panelPengaturanSuratRekap');
  if (!panel) return;
  if (stateRekapJadwal.showSettings) {
    const p = getPeriodeDipilihRekap();
    if (p) isiFormPengaturanRekap(p);
    panel.classList.remove('hidden');
  } else {
    panel.classList.add('hidden');
  }
}

function getPeriodeDipilihRekap() {
  return stateRekapJadwal.periodeList.find(p => Number(p.id) === Number(stateRekapJadwal.periodeDipilihId)) || null;
}

function isiFormPengaturanRekap(p) {
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
  setVal('rekSetNamaPeriode', p.nama_periode);
  setVal('rekSetJudulPemberitahuan', p.judul_pemberitahuan);
  setVal('rekSetJudulTabel', p.judul_tabel);
  setVal('rekSetTeksPengantar', p.teks_pengantar);
  setVal('rekSetCatatanBawah', p.catatan_bawah);
  setVal('rekSetKota', p.kota_surat || 'Samarinda');
  setVal('rekSetTanggalSurat', p.tanggal_surat ? normalisasiTanggalIso(p.tanggal_surat) : new Date().toISOString().split('T')[0]);
  setVal('rekSetJabatan', p.jabatan_penandatangan || 'KUPA. Bahasa');
  setVal('rekSetNamaTTD', p.nama_penandatangan || '');
  setVal('rekSetNipTTD', p.nip_penandatangan || '');
}

async function muatItemPeriodeDipilih() {
  if (!stateRekapJadwal.periodeDipilihId) {
    stateRekapJadwal.itemList = [];
    return;
  }
  const { data, error } = await window.supabaseClient
    .from('rekap_jadwal_item')
    .select('*')
    .eq('periode_id', stateRekapJadwal.periodeDipilihId)
    .order('tanggal', { ascending: true })
    .order('id', { ascending: true });

  if (error) throw error;
  stateRekapJadwal.itemList = (data || []).sort((a, b) => {
    const cmpTgl = normalisasiTanggalIso(a.tanggal).localeCompare(normalisasiTanggalIso(b.tanggal));
    if (cmpTgl !== 0) return cmpTgl;
    const cmpWkt = parseMenitMulaiWaktu(a.waktu) - parseMenitMulaiWaktu(b.waktu);
    if (cmpWkt !== 0) return cmpWkt;
    return normalisasiKodeLabRekap(a.ruang_lab).localeCompare(normalisasiKodeLabRekap(b.ruang_lab));
  });
}

async function muatDataRekapJadwal(resetKeAktif = false) {
  const konten = document.getElementById('kontenRekapJadwal');
  stateRekapJadwal.sedangLoading = true;
  if (konten) {
    konten.innerHTML = `<div class="h-full flex items-center justify-center text-slate-500 text-xs font-bold">Memuat data Rekap Jadwal ${escapeHtml(stateRekapJadwal.jenisTes)}...</div>`;
  }

  try {
    const jenis = stateRekapJadwal.jenisTes;
    // Pastikan periode aktif tersedia
    await getOrCreatePeriodeAktif(jenis);

    const [periodeList, missingLogs] = await Promise.all([
      fetchPeriodeListRekap(jenis),
      cekJadwalLogBelumMasukRekap(jenis)
    ]);

    stateRekapJadwal.periodeList = periodeList;
    stateRekapJadwal.missingJadwalLogs = missingLogs;

    if (resetKeAktif || !periodeList.some(p => Number(p.id) === Number(stateRekapJadwal.periodeDipilihId))) {
      const aktif = periodeList.find(p => p.status === 'AKTIF') || periodeList[0] || null;
      stateRekapJadwal.periodeDipilihId = aktif ? aktif.id : null;
    }

    await muatItemPeriodeDipilih();
    renderModalRekapJadwal();
  } catch (err) {
    if (konten) {
      if (isTabelRekapBelumAdaError(err)) {
        konten.innerHTML = `
          <div class="max-w-xl mx-auto my-8 p-6 bg-white rounded-2xl border border-rose-200 text-center space-y-2">
            <i class="ri-database-2-line text-3xl text-rose-500"></i>
            <h4 class="text-sm font-extrabold text-slate-800">Tabel Rekap Jadwal Belum Dibuat di Supabase</h4>
            <p class="text-xs text-slate-600 leading-relaxed">
              Jalankan file <strong>sql_rekap_jadwal.sql</strong> di <strong>Supabase SQL Editor</strong> terlebih dahulu untuk membuat tabel <code>periode_jadwal</code> dan <code>rekap_jadwal_item</code>.
            </p>
          </div>
        `;
      } else {
        konten.innerHTML = `<div class="p-6 text-center text-rose-600 text-xs font-bold">Gagal memuat Rekap Jadwal: ${escapeHtml(err.message)}</div>`;
      }
    }
  } finally {
    stateRekapJadwal.sedangLoading = false;
  }
}

function kelompokkanItemPerTanggal(items) {
  const mapTgl = new Map();
  (items || []).forEach(item => {
    const tgl = normalisasiTanggalIso(item.tanggal);
    if (!mapTgl.has(tgl)) mapTgl.set(tgl, new Map());
    const mapWaktu = mapTgl.get(tgl);
    const wkt = normalisasiTeks(item.waktu) || ekstrakWaktuDariSesi(item.sesi);
    if (!mapWaktu.has(wkt)) mapWaktu.set(wkt, { waktu: wkt, labA: [], labB: [] });
    const slot = mapWaktu.get(wkt);
    if (normalisasiKodeLabRekap(item.ruang_lab) === 'LAB B') slot.labB.push(item);
    else slot.labA.push(item);
  });

  const sortedTgl = [...mapTgl.keys()].sort((a, b) => a.localeCompare(b));
  return sortedTgl.map(tgl => {
    const slots = [...mapTgl.get(tgl).values()].sort(
      (a, b) => parseMenitMulaiWaktu(a.waktu) - parseMenitMulaiWaktu(b.waktu)
    );
    return {
      tanggal: tgl,
      infoTanggal: formatTanggalIndoUpper(tgl),
      slots
    };
  });
}

function renderModalRekapJadwal() {
  const tabToefl = document.getElementById('tabRekapTOEFL');
  const tabSspect = document.getElementById('tabRekapSSPECT');
  const aktifCls = 'px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-all bg-white text-polnes-dark shadow-sm';
  const idleCls = 'px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-all text-slate-600 hover:text-slate-900';
  if (tabToefl) tabToefl.className = stateRekapJadwal.jenisTes === 'TOEFL' ? aktifCls : idleCls;
  if (tabSspect) tabSspect.className = stateRekapJadwal.jenisTes === 'SSPECT' ? aktifCls : idleCls;

  const selectPeriode = document.getElementById('selectPeriodeRekap');
  if (selectPeriode) {
    selectPeriode.innerHTML = stateRekapJadwal.periodeList.map(p => {
      const label = `${p.status === 'AKTIF' ? 'AKTIF' : 'SELESAI'} — ${p.nama_periode}`;
      return `<option value="${Number(p.id)}">${escapeHtml(label)}</option>`;
    }).join('');
    if (stateRekapJadwal.periodeDipilihId) selectPeriode.value = String(stateRekapJadwal.periodeDipilihId);
  }

  const periode = getPeriodeDipilihRekap();
  const isAktif = Boolean(periode && periode.status === 'AKTIF');

  const badge = document.getElementById('badgeStatusPeriodeRekap');
  if (badge) {
    badge.textContent = isAktif ? 'AKTIF' : 'SELESAI (ARSIP)';
    badge.className = isAktif
      ? 'px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase bg-emerald-100 text-emerald-700'
      : 'px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase bg-slate-200 text-slate-700';
  }

  const toolbar = document.getElementById('toolbarAksiPeriodeRekap');
  if (toolbar && periode) {
    if (isAktif) {
      toolbar.innerHTML = `
        <button type="button" onclick="togglePanelPengaturanRekap()" class="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1">
          <i class="ri-settings-3-line"></i> Pengaturan Surat
        </button>
        <button type="button" onclick="bukaModalTambahItemRekap()" class="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1">
          <i class="ri-add-line"></i> Tambah Manual
        </button>
        <button type="button" onclick="bukaModalTutupPeriodeRekap()" class="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold flex items-center gap-1 shadow-sm">
          <i class="ri-archive-line"></i> Tutup Periode &amp; Mulai Baru
        </button>
      `;
    } else {
      toolbar.innerHTML = `
        <button type="button" onclick="togglePanelPengaturanRekap()" class="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1">
          <i class="ri-settings-3-line"></i> Pengaturan Surat
        </button>
        <button type="button" onclick="bukaKembaliPeriodeArsip(${Number(periode.id)})" class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1">
          <i class="ri-lock-unlock-line"></i> Buka Kembali Periode
        </button>
      `;
    }
  }

  const panelSet = document.getElementById('panelPengaturanSuratRekap');
  if (panelSet) {
    if (stateRekapJadwal.showSettings && periode) {
      isiFormPengaturanRekap(periode);
      panelSet.classList.remove('hidden');
    } else {
      panelSet.classList.add('hidden');
    }
  }

  const banner = document.getElementById('bannerInfoRekapJadwal');
  if (banner) {
    if (isAktif && stateRekapJadwal.missingJadwalLogs.length > 0) {
      banner.classList.remove('hidden');
      banner.innerHTML = `
        <div class="flex items-center gap-2">
          <i class="ri-information-line text-base"></i>
          <span>Ditemukan <strong>${stateRekapJadwal.missingJadwalLogs.length} jadwal terkunci</strong> di Histori (${escapeHtml(stateRekapJadwal.jenisTes)}) yang belum masuk ke rekap periode ini.</span>
        </div>
        <button type="button" onclick="tarikJadwalLogKePeriodeAktif()" class="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-extrabold">
          Tarik Jadwal Lama
        </button>
      `;
    } else {
      banner.classList.add('hidden');
      banner.innerHTML = '';
    }
  }

  const btnTbl = document.getElementById('btnViewTabelRekap');
  const btnPdf = document.getElementById('btnViewPdfRekap');
  const vActive = 'px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all flex items-center gap-1 bg-polnes-main text-white shadow-sm';
  const vIdle = 'px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 bg-white border border-slate-200 text-slate-600 hover:bg-slate-100';
  if (btnTbl) btnTbl.className = stateRekapJadwal.viewMode === 'tabel' ? vActive : vIdle;
  if (btnPdf) btnPdf.className = stateRekapJadwal.viewMode === 'pdf' ? vActive : vIdle;

  const groups = kelompokkanItemPerTanggal(stateRekapJadwal.itemList);
  const totalMhs = stateRekapJadwal.itemList.reduce((s, it) => s + (Number(it.jumlah_mhs) || 0), 0);
  const statEl = document.getElementById('ringkasanStatRekap');
  if (statEl) {
    statEl.textContent = `${groups.length} Hari • ${stateRekapJadwal.itemList.length} Kelas • ${totalMhs} Mahasiswa`;
  }

  if (stateRekapJadwal.viewMode === 'pdf') {
    renderPratinjauPdfRekap(periode, stateRekapJadwal.itemList);
  } else {
    renderTabelMatriksRekap(groups, isAktif);
  }
}

function renderCellLabMatriksHtml(itemList, isAktif) {
  if (!itemList || itemList.length === 0) {
    return `<span class="text-slate-300 text-[11px] italic">-</span>`;
  }
  return itemList.map(it => `
    <div class="group flex items-start justify-between gap-1.5 py-0.5 border-b last:border-b-0 border-slate-100">
      <div class="min-w-0 text-left">
        <div class="text-[11px] font-bold text-slate-800 leading-snug">${escapeHtml(it.label_kelas_pdf)}</div>
        <div class="flex items-center gap-1.5 mt-0.5 flex-wrap">
          <span class="text-[10px] font-semibold text-slate-500">${Number(it.jumlah_mhs) || 0} mhs</span>
          ${it.is_manual ? '<span class="px-1.5 py-0.2 rounded bg-sky-100 text-sky-700 text-[9px] font-bold">MANUAL</span>' : ''}
        </div>
      </div>
      ${isAktif ? `
        <div class="flex items-center gap-1 shrink-0 opacity-80 group-hover:opacity-100">
          <button type="button" onclick="bukaModalEditItemRekap(${Number(it.id)})" title="Edit tampilan baris ini" class="w-6 h-6 rounded bg-amber-100 hover:bg-amber-500 hover:text-white text-amber-700 flex items-center justify-center text-[11px]">
            <i class="ri-pencil-line"></i>
          </button>
          <button type="button" onclick="hapusItemRekap(${Number(it.id)})" title="Hapus dari Rekap" class="w-6 h-6 rounded bg-rose-100 hover:bg-rose-500 hover:text-white text-rose-700 flex items-center justify-center text-[11px]">
            <i class="ri-delete-bin-line"></i>
          </button>
        </div>
      ` : ''}
    </div>
  `).join('');
}

function renderTabelMatriksRekap(groups, isAktif) {
  const konten = document.getElementById('kontenRekapJadwal');
  if (!konten) return;

  if (!groups || groups.length === 0) {
    konten.innerHTML = `
      <div class="max-w-lg mx-auto my-12 p-8 bg-white rounded-2xl border border-dashed border-slate-300 text-center space-y-2">
        <i class="ri-calendar-line text-3xl text-slate-300"></i>
        <p class="text-sm font-bold text-slate-700">Belum ada jadwal di periode ${escapeHtml(stateRekapJadwal.jenisTes)} ini</p>
        <p class="text-xs text-slate-500">Kunci sesi ujian di halaman utama atau klik <strong>Tambah Manual</strong> (mis. untuk kelas S2).</p>
      </div>
    `;
    return;
  }

  let bodyHtml = '';
  groups.forEach((grp, gIdx) => {
    grp.slots.forEach((slot, sIdx) => {
      bodyHtml += `<tr class="bg-white hover:bg-slate-50/70">`;
      if (sIdx === 0) {
        bodyHtml += `
          <td rowspan="${grp.slots.length}" class="border border-slate-400 px-2 py-2 text-center align-middle font-extrabold text-[11px] text-slate-900 bg-slate-50 whitespace-nowrap">${escapeHtml(grp.infoTanggal.hari)}</td>
          <td rowspan="${grp.slots.length}" class="border border-slate-400 px-2 py-2 text-center align-middle font-extrabold text-[11px] text-slate-900 bg-slate-50 whitespace-nowrap">${escapeHtml(grp.infoTanggal.tanggalPendek)}</td>
        `;
      }
      bodyHtml += `
        <td class="border border-slate-400 px-2 py-2 text-center align-middle font-bold text-[11px] text-slate-800 whitespace-nowrap">${escapeHtml(slot.waktu)}</td>
        <td class="border border-slate-400 p-0 w-2" style="background:#ffff00;"></td>
        <td class="border border-slate-400 px-2.5 py-2 align-middle">${renderCellLabMatriksHtml(slot.labA, isAktif)}</td>
        <td class="border border-slate-400 p-0 w-2" style="background:#ffff00;"></td>
        <td class="border border-slate-400 px-2.5 py-2 align-middle">${renderCellLabMatriksHtml(slot.labB, isAktif)}</td>
      </tr>`;
    });

    if (gIdx < groups.length - 1) {
      bodyHtml += `
        <tr>
          <td colspan="3" class="border border-slate-400 h-2.5 p-0" style="background:#92d050;"></td>
          <td class="border border-slate-400 h-2.5 p-0" style="background:#ffff00;"></td>
          <td class="border border-slate-400 h-2.5 p-0" style="background:#92d050;"></td>
          <td class="border border-slate-400 h-2.5 p-0" style="background:#ffff00;"></td>
          <td class="border border-slate-400 h-2.5 p-0" style="background:#92d050;"></td>
        </tr>
      `;
    }
  });

  konten.innerHTML = `
    <div class="bg-white rounded-xl shadow-sm border border-slate-200 overflow-x-auto">
      <table class="w-full border-collapse">
        <thead>
          <tr class="text-slate-900 text-xs font-extrabold uppercase">
            <th colspan="2" class="border border-slate-400 px-3 py-2.5 text-center" style="background:#92d050;">HARI / TANGGAL</th>
            <th class="border border-slate-400 px-3 py-2.5 text-center w-28" style="background:#92d050;">WAKTU</th>
            <th class="border border-slate-400 p-0 w-2" style="background:#ffff00;"></th>
            <th class="border border-slate-400 px-3 py-2.5 text-center min-w-[230px]" style="background:#92d050;">LAB A</th>
            <th class="border border-slate-400 p-0 w-2" style="background:#ffff00;"></th>
            <th class="border border-slate-400 px-3 py-2.5 text-center min-w-[230px]" style="background:#92d050;">LAB B</th>
          </tr>
        </thead>
        <tbody>${bodyHtml}</tbody>
      </table>
    </div>
  `;
}

async function simpanPengaturanPeriodeRekap(e) {
  e.preventDefault();
  const periode = getPeriodeDipilihRekap();
  if (!periode) return;

  const btn = document.getElementById('btnSimpanPengaturanRekap');
  if (btn) btn.disabled = true;

  try {
    const payload = {
      nama_periode: normalisasiTeks(document.getElementById('rekSetNamaPeriode').value),
      judul_pemberitahuan: normalisasiTeks(document.getElementById('rekSetJudulPemberitahuan').value),
      judul_tabel: normalisasiTeks(document.getElementById('rekSetJudulTabel').value),
      teks_pengantar: String(document.getElementById('rekSetTeksPengantar').value || '').trim(),
      catatan_bawah: String(document.getElementById('rekSetCatatanBawah').value || '').trim(),
      kota_surat: normalisasiTeks(document.getElementById('rekSetKota').value) || 'Samarinda',
      tanggal_surat: normalisasiTanggalIso(document.getElementById('rekSetTanggalSurat').value),
      jabatan_penandatangan: normalisasiTeks(document.getElementById('rekSetJabatan').value) || 'KUPA. Bahasa',
      nama_penandatangan: normalisasiTeks(document.getElementById('rekSetNamaTTD').value),
      nip_penandatangan: normalisasiTeks(document.getElementById('rekSetNipTTD').value)
    };

    const { error } = await window.supabaseClient
      .from('periode_jadwal')
      .update(payload)
      .eq('id', periode.id);

    if (error) throw error;

    Object.assign(periode, payload);
    stateRekapJadwal.showSettings = false;
    renderModalRekapJadwal();
    alert('Pengaturan surat berhasil disimpan.');
  } catch (err) {
    alert('Gagal menyimpan pengaturan surat: ' + err.message);
  } finally {
    if (btn) btn.disabled = false;
  }
}

function bukaModalTambahItemRekap() {
  stateRekapJadwal.editingItemId = null;
  document.getElementById('judulModalFormItemRekap').textContent = 'Tambah Jadwal Manual (Mis. S2 / Khusus)';
  document.getElementById('itemRekapTanggal').value = new Date().toISOString().split('T')[0];
  document.getElementById('itemRekapWaktu').value = '08.00 - 10.00';
  document.getElementById('itemRekapLab').value = 'Lab A';
  document.getElementById('itemRekapJumlah').value = '0';
  document.getElementById('itemRekapLabelPdf').value = '';

  const m = document.getElementById('modalFormItemRekap');
  m.classList.remove('hidden');
  m.classList.add('flex');
}

function bukaModalEditItemRekap(itemId) {
  const it = stateRekapJadwal.itemList.find(x => Number(x.id) === Number(itemId));
  if (!it) return;

  stateRekapJadwal.editingItemId = it.id;
  document.getElementById('judulModalFormItemRekap').textContent = 'Edit Baris Rekap Jadwal';
  document.getElementById('itemRekapTanggal').value = normalisasiTanggalIso(it.tanggal);
  document.getElementById('itemRekapWaktu').value = normalisasiTeks(it.waktu);
  document.getElementById('itemRekapLab').value = normalisasiKodeLabRekap(it.ruang_lab) === 'LAB B' ? 'Lab B' : 'Lab A';
  document.getElementById('itemRekapJumlah').value = String(Number(it.jumlah_mhs) || 0);
  document.getElementById('itemRekapLabelPdf').value = normalisasiTeks(it.label_kelas_pdf);

  const m = document.getElementById('modalFormItemRekap');
  m.classList.remove('hidden');
  m.classList.add('flex');
}

function tutupModalFormItemRekap() {
  const m = document.getElementById('modalFormItemRekap');
  if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
  stateRekapJadwal.editingItemId = null;
}

async function simpanFormItemRekap(e) {
  e.preventDefault();
  const periode = getPeriodeDipilihRekap();
  if (!periode) return;

  const tanggal = normalisasiTanggalIso(document.getElementById('itemRekapTanggal').value);
  const waktu = normalisasiTeks(document.getElementById('itemRekapWaktu').value);
  const ruangLab = normalisasiTeks(document.getElementById('itemRekapLab').value);
  const jumlahMhs = parseInt(document.getElementById('itemRekapJumlah').value || '0', 10) || 0;
  const labelPdf = normalisasiTeks(document.getElementById('itemRekapLabelPdf').value).toUpperCase();

  if (!tanggal || !waktu || !labelPdf) {
    alert('Tanggal, Waktu, dan Label Kelas wajib diisi.');
    return;
  }

  stateRekapJadwal.sedangMenyimpan = true;
  const btn = document.getElementById('btnSimpanItemRekap');
  if (btn) btn.disabled = true;

  try {
    if (stateRekapJadwal.editingItemId) {
      const { error } = await window.supabaseClient
        .from('rekap_jadwal_item')
        .update({
          tanggal,
          waktu,
          ruang_lab: ruangLab,
          label_kelas_pdf: labelPdf,
          jumlah_mhs: jumlahMhs,
          updated_at: new Date().toISOString()
        })
        .eq('id', stateRekapJadwal.editingItemId);
      if (error) throw error;
    } else {
      const { error } = await window.supabaseClient
        .from('rekap_jadwal_item')
        .insert([{
          periode_id: periode.id,
          jadwal_id: null,
          jenis_tes: stateRekapJadwal.jenisTes,
          tanggal,
          sesi: `MANUAL (${waktu})`,
          waktu,
          ruang_lab: ruangLab,
          nama_kelas: labelPdf,
          program_studi: '',
          label_kelas_pdf: labelPdf,
          jumlah_mhs: jumlahMhs,
          is_manual: true,
          updated_at: new Date().toISOString()
        }]);
      if (error) throw error;
    }

    tutupModalFormItemRekap();
    await muatItemPeriodeDipilih();
    renderModalRekapJadwal();
  } catch (err) {
    alert('Gagal menyimpan baris Rekap Jadwal: ' + err.message);
  } finally {
    stateRekapJadwal.sedangMenyimpan = false;
    if (btn) btn.disabled = false;
  }
}

async function hapusItemRekap(itemId) {
  const it = stateRekapJadwal.itemList.find(x => Number(x.id) === Number(itemId));
  if (!it) return;

  const pesan = it.is_manual
    ? `Hapus jadwal manual "${it.label_kelas_pdf}" dari Rekap Jadwal?`
    : `Hapus "${it.label_kelas_pdf}" dari Rekap Jadwal ini?\n\n(Data di tabel Histori jadwal_log tidak ikut dihapus.)`;

  if (!confirm(pesan)) return;

  try {
    const { error } = await window.supabaseClient
      .from('rekap_jadwal_item')
      .delete()
      .eq('id', itemId);
    if (error) throw error;

    await muatItemPeriodeDipilih();
    renderModalRekapJadwal();
  } catch (err) {
    alert('Gagal menghapus baris Rekap Jadwal: ' + err.message);
  }
}

/* ============================================================================
 * TUTUP PERIODE (ARSIPKAN) & BUKA KEMBALI PERIODE ARSIP
 * ============================================================================ */

function bukaModalTutupPeriodeRekap() {
  const periode = getPeriodeDipilihRekap();
  if (!periode || periode.status !== 'AKTIF') return;

  const items = stateRekapJadwal.itemList;
  const totalMhs = items.reduce((s, it) => s + (Number(it.jumlah_mhs) || 0), 0);
  const tglUrut = [...new Set(items.map(it => normalisasiTanggalIso(it.tanggal)))].sort();
  const rentangTgl = tglUrut.length > 0
    ? `${formatTanggalSuratIndo(tglUrut[0])} s.d. ${formatTanggalSuratIndo(tglUrut[tglUrut.length - 1])}`
    : '-';

  const ringkasanEl = document.getElementById('ringkasanTutupPeriodeRekap');
  if (ringkasanEl) {
    ringkasanEl.innerHTML = `
      <div><strong>Periode yang akan diarsipkan:</strong> ${escapeHtml(periode.nama_periode)}</div>
      <div><strong>Jumlah kelas:</strong> ${items.length} kelas (${totalMhs} mahasiswa)</div>
      <div><strong>Rentang tanggal:</strong> ${escapeHtml(rentangTgl)}</div>
    `;
  }

  const warnAntreanEl = document.getElementById('peringatanAntreanTutupPeriode');
  if (warnAntreanEl) {
    const listAntrean = Array.isArray(uploadedMahasiswaList) ? uploadedMahasiswaList : [];
    const kelasAntrean = [...new Set(listAntrean.map(m => m.nama_kelas))];
    if (kelasAntrean.length > 0) {
      warnAntreanEl.classList.remove('hidden');
      warnAntreanEl.innerHTML = `<i class="ri-error-warning-line"></i> Perhatian: masih ada <strong>${kelasAntrean.length} kelas (${listAntrean.length} mahasiswa)</strong> di antrean yang belum dijadwalkan.`;
    } else {
      warnAntreanEl.classList.add('hidden');
      warnAntreanEl.innerHTML = '';
    }
  }

  const defNext = defaultMetaPeriodeJadwal(stateRekapJadwal.jenisTes, stateRekapJadwal.periodeList.length + 1);
  document.getElementById('inputNamaPeriodeBaruRekap').value = defNext.nama_periode;
  document.getElementById('cbKonfirmasiTutupPeriode').checked = false;
  document.getElementById('btnKonfirmasiTutupPeriode').disabled = true;

  const m = document.getElementById('modalTutupPeriodeRekap');
  m.classList.remove('hidden');
  m.classList.add('flex');
}

function tutupModalTutupPeriodeRekap() {
  const m = document.getElementById('modalTutupPeriodeRekap');
  if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
}

function toggleBtnKonfirmasiTutupPeriode() {
  const cb = document.getElementById('cbKonfirmasiTutupPeriode');
  const btn = document.getElementById('btnKonfirmasiTutupPeriode');
  if (btn) btn.disabled = !(cb && cb.checked);
}

async function eksekusiTutupPeriodeRekap() {
  const periode = getPeriodeDipilihRekap();
  if (!periode || periode.status !== 'AKTIF') return;

  const namaBaru = normalisasiTeks(document.getElementById('inputNamaPeriodeBaruRekap').value);
  if (!namaBaru) {
    alert('Nama periode baru wajib diisi.');
    return;
  }

  stateRekapJadwal.sedangMenyimpan = true;
  const btn = document.getElementById('btnKonfirmasiTutupPeriode');
  if (btn) btn.disabled = true;

  try {
    const { error: errClose } = await window.supabaseClient
      .from('periode_jadwal')
      .update({ status: 'SELESAI', closed_at: new Date().toISOString() })
      .eq('id', periode.id);

    if (errClose) throw errClose;

    const payloadBaru = defaultMetaPeriodeJadwal(stateRekapJadwal.jenisTes, stateRekapJadwal.periodeList.length + 1);
    payloadBaru.nama_periode = namaBaru;
    payloadBaru.kota_surat = periode.kota_surat || payloadBaru.kota_surat;
    payloadBaru.jabatan_penandatangan = periode.jabatan_penandatangan || payloadBaru.jabatan_penandatangan;
    payloadBaru.nama_penandatangan = periode.nama_penandatangan || payloadBaru.nama_penandatangan;
    payloadBaru.nip_penandatangan = periode.nip_penandatangan || payloadBaru.nip_penandatangan;

    const { error: errNew } = await window.supabaseClient
      .from('periode_jadwal')
      .insert([payloadBaru]);

    if (errNew) throw errNew;

    tutupModalTutupPeriodeRekap();
    alert(`Periode "${periode.nama_periode}" berhasil diarsipkan. Periode baru "${namaBaru}" telah dimulai.`);
    await muatDataRekapJadwal(true);
  } catch (err) {
    alert('Gagal menutup periode: ' + err.message);
  } finally {
    stateRekapJadwal.sedangMenyimpan = false;
    toggleBtnKonfirmasiTutupPeriode();
  }
}

async function bukaKembaliPeriodeArsip(periodeId) {
  const target = stateRekapJadwal.periodeList.find(p => Number(p.id) === Number(periodeId));
  if (!target || target.status !== 'SELESAI') return;

  const aktifSekarang = stateRekapJadwal.periodeList.find(p => p.status === 'AKTIF');
  if (aktifSekarang && Number(aktifSekarang.id) !== Number(target.id)) {
    const { count } = await window.supabaseClient
      .from('rekap_jadwal_item')
      .select('id', { count: 'exact', head: true })
      .eq('periode_id', aktifSekarang.id);

    if (count && count > 0) {
      alert(`Tidak dapat membuka kembali "${target.nama_periode}" karena periode aktif "${aktifSekarang.nama_periode}" sudah berisi ${count} kelas. Tutup/arsipkan periode aktif terlebih dahulu.`);
      return;
    }

    if (!confirm(`Periode aktif "${aktifSekarang.nama_periode}" saat ini kosong.\nHapus slot kosong tersebut dan buka kembali "${target.nama_periode}" sebagai periode AKTIF?`)) {
      return;
    }

    const { error: errDelEmpty } = await window.supabaseClient
      .from('periode_jadwal')
      .delete()
      .eq('id', aktifSekarang.id);
    if (errDelEmpty) {
      alert('Gagal memindahkan status aktif: ' + errDelEmpty.message);
      return;
    }
  } else {
    if (!confirm(`Buka kembali "${target.nama_periode}" menjadi periode AKTIF?`)) return;
  }

  try {
    const { error } = await window.supabaseClient
      .from('periode_jadwal')
      .update({ status: 'AKTIF', closed_at: null })
      .eq('id', target.id);
    if (error) throw error;

    alert(`Periode "${target.nama_periode}" kini kembali AKTIF.`);
    stateRekapJadwal.periodeDipilihId = target.id;
    await muatDataRekapJadwal(false);
  } catch (err) {
    alert('Gagal membuka kembali periode: ' + err.message);
  }
}

/* ============================================================================
 * GENERATOR PDF REKAP JADWAL (GAYA POLNES: HIJAU #92D050 & KUNING #FFFF00)
 * ============================================================================ */

function buildDocRekapJadwalPdf(periode, items) {
  if (!window.jspdf || typeof window.jspdf.jsPDF !== 'function') {
    throw new Error('Library jsPDF tidak terdeteksi.');
  }
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF('p', 'mm', 'a4');
  if (typeof doc.autoTable !== 'function') {
    throw new Error('Library jspdf-autotable tidak terdeteksi.');
  }

  const marginLeft = 12;
  const marginRight = 12;
  const pageWidth = 210;
  const pageHeight = 297;
  const pageBottom = pageHeight - 13;
  const contentWidth = pageWidth - marginLeft - marginRight; // 186 mm

  const colWidths = [21, 27, 25, 2.5, 54, 2.5, 54]; // Total 186 mm
  const GREEN = [146, 208, 80]; // #92D050
  const YELLOW = [255, 255, 0]; // #FFFF00

  let cursorY = 15;

  // Header Surat (Halaman 1)
  doc.setTextColor(0, 0, 0);
  doc.setFont('times', 'bold');
  doc.setFontSize(14);
  doc.text(normalisasiTeks(periode.judul_pemberitahuan || `PEMBERITAHUAN TES ${periode.jenis_tes} POLNES`), pageWidth / 2, cursorY, { align: 'center' });
  cursorY += 8;

  doc.setFont('times', 'normal');
  doc.setFontSize(8.8);
  const paragrafList = String(periode.teks_pengantar || '')
    .split(/\n\s*\n/)
    .map(p => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  paragrafList.forEach(p => {
    const lines = doc.splitTextToSize(p, contentWidth);
    doc.text(p, marginLeft, cursorY, { align: 'justify', maxWidth: contentWidth });
    cursorY += lines.length * 4.0 + 3.2;
  });

  cursorY += 1.5;
  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.text(normalisasiTeks(periode.judul_tabel || `JADWAL TEST ${periode.jenis_tes} POLNES`), pageWidth / 2, cursorY, { align: 'center' });
  cursorY += 5.5;

  const groups = kelompokkanItemPerTanggal(items);

  // Estimasi tinggi per grup hari agar rowSpan TIDAK PERNAH terpotong lintas halaman
  doc.setFont('times', 'normal');
  doc.setFontSize(8);
  const estHeightGroup = (grp) => {
    let h = 0;
    grp.slots.forEach(slot => {
      const txtA = slot.labA.map(x => x.label_kelas_pdf).join('\n') || '-';
      const txtB = slot.labB.map(x => x.label_kelas_pdf).join('\n') || '-';
      const linesA = doc.splitTextToSize(txtA, colWidths[4] - 3).length;
      const linesB = doc.splitTextToSize(txtB, colWidths[6] - 3).length;
      const maxL = Math.max(1, linesA, linesB);
      h += Math.max(7.2, maxL * 3.4 + 3.0);
    });
    return h;
  };

  const headRow = [[
    { content: 'HARI / TANGGAL', colSpan: 2, styles: { fillColor: GREEN, textColor: [0, 0, 0], halign: 'center', valign: 'middle', fontStyle: 'bold' } },
    { content: 'WAKTU', styles: { fillColor: GREEN, textColor: [0, 0, 0], halign: 'center', valign: 'middle', fontStyle: 'bold' } },
    { content: '', styles: { fillColor: YELLOW, cellPadding: 0 } },
    { content: 'LAB A', styles: { fillColor: GREEN, textColor: [0, 0, 0], halign: 'center', valign: 'middle', fontStyle: 'bold' } },
    { content: '', styles: { fillColor: YELLOW, cellPadding: 0 } },
    { content: 'LAB B', styles: { fillColor: GREEN, textColor: [0, 0, 0], halign: 'center', valign: 'middle', fontStyle: 'bold' } }
  ]];

  // Bagi grup hari ke potongan halaman utuh
  const pageChunks = [];
  let curChunk = [];
  let usedY = cursorY + 9; // tinggi header tabel ~9 mm

  groups.forEach((grp) => {
    const hGrp = estHeightGroup(grp);
    const sepH = curChunk.length > 0 ? 4.2 : 0;
    if (curChunk.length > 0 && usedY + sepH + hGrp > pageBottom) {
      pageChunks.push(curChunk);
      curChunk = [grp];
      usedY = 14 + 9 + hGrp;
    } else {
      curChunk.push(grp);
      usedY += sepH + hGrp;
    }
  });
  if (curChunk.length > 0) pageChunks.push(curChunk);

  let lastTableY = cursorY;

  pageChunks.forEach((chunk, pIdx) => {
    if (pIdx > 0) {
      doc.addPage();
      cursorY = 14;
    }

    const bodyRows = [];
    chunk.forEach((grp, gIdx) => {
      grp.slots.forEach((slot, sIdx) => {
        const txtA = slot.labA.map(x => x.label_kelas_pdf).join('\n');
        const txtB = slot.labB.map(x => x.label_kelas_pdf).join('\n');
        const row = [];
        if (sIdx === 0) {
          row.push({
            content: grp.infoTanggal.hari,
            rowSpan: grp.slots.length,
            styles: { halign: 'center', valign: 'middle', fontStyle: 'bold', fontSize: 8 }
          });
          row.push({
            content: grp.infoTanggal.tanggalPendek,
            rowSpan: grp.slots.length,
            styles: { halign: 'center', valign: 'middle', fontStyle: 'bold', fontSize: 7.8 }
          });
        }
        row.push({ content: slot.waktu, styles: { halign: 'center', valign: 'middle', fontSize: 7.8 } });
        row.push({ content: '', styles: { fillColor: YELLOW, cellPadding: 0 } });
        row.push({ content: txtA, styles: { halign: 'left', valign: 'middle', fontSize: 7.6 } });
        row.push({ content: '', styles: { fillColor: YELLOW, cellPadding: 0 } });
        row.push({ content: txtB, styles: { halign: 'left', valign: 'middle', fontSize: 7.6 } });
        bodyRows.push(row);
      });

      if (gIdx < chunk.length - 1) {
        bodyRows.push([
          { content: '', colSpan: 3, styles: { fillColor: GREEN, minCellHeight: 4, cellPadding: 0 } },
          { content: '', styles: { fillColor: YELLOW, minCellHeight: 4, cellPadding: 0 } },
          { content: '', styles: { fillColor: GREEN, minCellHeight: 4, cellPadding: 0 } },
          { content: '', styles: { fillColor: YELLOW, minCellHeight: 4, cellPadding: 0 } },
          { content: '', styles: { fillColor: GREEN, minCellHeight: 4, cellPadding: 0 } }
        ]);
      }
    });

    doc.autoTable({
      startY: cursorY,
      margin: { left: marginLeft, right: marginRight, top: 14, bottom: 13 },
      head: headRow,
      body: bodyRows,
      theme: 'grid',
      styles: {
        font: 'times',
        fontSize: 8,
        textColor: [0, 0, 0],
        lineColor: [0, 0, 0],
        lineWidth: 0.25,
        cellPadding: { top: 1.5, right: 1.8, bottom: 1.5, left: 1.8 },
        overflow: 'linebreak'
      },
      headStyles: {
        font: 'times',
        fontStyle: 'bold',
        fontSize: 8.2,
        minCellHeight: 8.5,
        lineColor: [0, 0, 0],
        lineWidth: 0.25
      },
      columnStyles: {
        0: { cellWidth: colWidths[0] },
        1: { cellWidth: colWidths[1] },
        2: { cellWidth: colWidths[2] },
        3: { cellWidth: colWidths[3] },
        4: { cellWidth: colWidths[4] },
        5: { cellWidth: colWidths[5] },
        6: { cellWidth: colWidths[6] }
      }
    });

    lastTableY = doc.lastAutoTable ? doc.lastAutoTable.finalY : cursorY + 20;
  });

  // Catatan Bawah & Tanda Tangan
  const catatanLines = String(periode.catatan_bawah || '')
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);

  doc.setFont('times', 'normal');
  doc.setFontSize(8.5);
  const catatanWrapped = catatanLines.map(line => doc.splitTextToSize(line, contentWidth));
  const tinggiCatatan = catatanWrapped.reduce((sum, arr) => sum + arr.length * 3.8 + 0.8, 0);
  const tinggiTTD = 31;
  let blockY = lastTableY + 7;

  if (blockY + tinggiCatatan + 6 + tinggiTTD > pageBottom) {
    doc.addPage();
    blockY = 18;
  }

  catatanWrapped.forEach(arr => {
    doc.text(arr, marginLeft, blockY);
    blockY += arr.length * 3.8 + 0.8;
  });

  const ttdY = blockY + 8;
  const centerX = pageWidth / 2;
  const kota = normalisasiTeks(periode.kota_surat) || 'Samarinda';
  const tglSurat = formatTanggalSuratIndo(periode.tanggal_surat);
  const jabatan = normalisasiTeks(periode.jabatan_penandatangan) || 'KUPA. Bahasa';
  const namaTTD = normalisasiTeks(periode.nama_penandatangan);
  const nipClean = normalisasiTeks(periode.nip_penandatangan).replace(/^NIP\.?\s*/i, '');

  doc.setFont('times', 'normal');
  doc.setFontSize(9.5);
  doc.text(`${kota}, ${tglSurat}`, centerX, ttdY, { align: 'center' });
  doc.text(jabatan, centerX, ttdY + 6, { align: 'center' });
  if (namaTTD) doc.text(namaTTD, centerX, ttdY + 22, { align: 'center' });
  if (nipClean) doc.text(`NIP ${nipClean}`, centerX, ttdY + 27, { align: 'center' });

  return doc;
}

function renderPratinjauPdfRekap(periode, items) {
  const konten = document.getElementById('kontenRekapJadwal');
  if (!konten) return;

  if (!periode || !items || items.length === 0) {
    stateRekapJadwal.pdfDoc = null;
    konten.innerHTML = `
      <div class="max-w-lg mx-auto my-12 p-8 bg-white rounded-2xl border border-dashed border-slate-300 text-center space-y-2">
        <i class="ri-file-pdf-line text-3xl text-slate-300"></i>
        <p class="text-sm font-bold text-slate-700">Pratinjau PDF belum tersedia</p>
        <p class="text-xs text-slate-500">Belum ada jadwal di periode ini. Kunci sesi ujian atau tambahkan baris manual terlebih dahulu.</p>
      </div>
    `;
    return;
  }

  try {
    const doc = buildDocRekapJadwalPdf(periode, items);
    stateRekapJadwal.pdfDoc = doc;

    const blob = doc.output('blob');
    if (stateRekapJadwal.pdfObjectUrl) {
      URL.revokeObjectURL(stateRekapJadwal.pdfObjectUrl);
    }
    stateRekapJadwal.pdfObjectUrl = URL.createObjectURL(blob);

    konten.innerHTML = `<iframe id="iframePreviewRekapPdf" src="${stateRekapJadwal.pdfObjectUrl}" class="w-full h-full min-h-[500px] rounded-xl border border-slate-300 bg-white shadow-inner"></iframe>`;
  } catch (err) {
    konten.innerHTML = `<div class="p-6 text-center text-rose-600 text-xs font-bold">Gagal membuat pratinjau PDF: ${escapeHtml(err.message)}</div>`;
  }
}

function unduhPdfRekapJadwal() {
  const periode = getPeriodeDipilihRekap();
  if (!periode || stateRekapJadwal.itemList.length === 0) {
    alert('Belum ada jadwal di periode ini untuk diunduh.');
    return;
  }
  const doc = stateRekapJadwal.pdfDoc || buildDocRekapJadwalPdf(periode, stateRekapJadwal.itemList);
  const slug = normalisasiTeks(periode.nama_periode).replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  doc.save(`Rekap_Jadwal_${stateRekapJadwal.jenisTes}_${slug || 'Polnes'}.pdf`);
}

function cetakPdfRekapJadwal() {
  const iframe = document.getElementById('iframePreviewRekapPdf');
  if (!iframe) {
    stateRekapJadwal.viewMode = 'pdf';
    renderModalRekapJadwal();
    setTimeout(() => {
      const f = document.getElementById('iframePreviewRekapPdf');
      if (f && f.contentWindow) f.contentWindow.print();
    }, 300);
    return;
  }
  if (iframe.contentWindow) iframe.contentWindow.print();
}
