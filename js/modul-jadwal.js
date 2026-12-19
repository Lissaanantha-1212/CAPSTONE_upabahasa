/**
 * MODUL PENJADWALAN - UPA BAHASA POLNES
 * (FULL VERSION UTUH + MULTI-SHEET/MULTI-TABEL + PENGUNCIAN BATAS TABEL KETAT
 *  + ANTI-HEADER GANDA + FILTER STATUS NON-AKTIF/MENGUNDURKAN DIRI + HAPUS PER KELAS)
 *
 * Kompatibel dengan:
 * - D4 UPW (single-table, nama sheet sudah mengandung UPW)
 * - D4 TRKBG (multi-table 2AB/4AB/6AB/8AB)
 * - D4 TRKBA (single-table tab 2/4/6/8 -> 2 TRKBA..8 TRKBA)
 * - Seluruh prodi POLNES lainnya (termasuk filter otomatis data di luar tabel & status non-aktif)
 */

let uploadedMahasiswaList = [];
let selectedKelasFilter = '';

/**
 * Daftar mapping Program Studi (kanonik) + kata kunci pengenal dari header Excel & nama file.
 * Nilai 'value' digunakan sebagai program_studi yang disimpan ke Supabase dan disinkronkan
 * dengan #selectProdi (mendukung variasi penamaan lama/baru tanpa memutus opsi HTML yang ada).
 */
const PRODI_MAP = [
  {
    kode: 'TRKBA',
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
    value: 'D4 - TEKNOLOGI REKAYASA KONSTRUKSI BANGUNAN GEDUNG',
    aliases: ['D4 - TEKNOLOGI REKAYASA KONSTRUKSI BAGUNAN GEDUNG'],
    keywords: [
      'TEKNOLOGI REKAYASA KONSTRUKSI BANGUNAN GEDUNG',
      'TEKNOLOGI REKAYASA KONSTRUKSI BAGUNAN GEDUNG', // antisipasi typo di file D4 TRKBG.xlsx
      'KONSTRUKSI BANGUNAN GEDUNG',
      'KONSTRUKSI BAGUNAN GEDUNG',
      'TRKBG'
    ]
  },
  {
    kode: 'RJJ',
    value: 'D4 - REKAYASA JALAN DAN JEMBATAN',
    keywords: ['REKAYASA JALAN DAN JEMBATAN', 'JALAN DAN JEMBATAN', 'RJJ', 'TRJJ']
  },
  {
    kode: 'UPW',
    value: 'D4 - USAHA PERJALANAN WISATA',
    keywords: ['USAHA PERJALANAN WISATA', 'UPW']
  },
  {
    kode: 'PAR',
    value: 'D3 - PARIWISATA',
    keywords: ['D3 - PARIWISATA', 'PRODI PARIWISATA', 'PROGRAM STUDI PARIWISATA']
  },
  {
    kode: 'AK',
    value: 'D3 - AKUNTANSI',
    keywords: ['D3 - AKUNTANSI', 'PROGRAM STUDI AKUNTANSI']
  },
  {
    kode: 'AKM',
    value: 'D4 - AKUNTANSI MANAJERIAL',
    keywords: ['AKUNTANSI MANAJERIAL', 'AKM']
  },
  {
    kode: 'KPB',
    value: 'D4 - KEUANGAN PERBANKAN',
    keywords: ['KEUANGAN PERBANKAN', 'KPB']
  },
  {
    kode: 'MP',
    value: 'D4 - MANAJEMEN PEMASARAN',
    keywords: ['MANAJEMEN PEMASARAN']
  },
  {
    kode: 'BD',
    value: 'D4 - BISNIS DIGITAL',
    keywords: ['BISNIS DIGITAL']
  },
  {
    kode: 'KPNK',
    value: 'D3 - KETATALAKSANAAN PELAYARAN DAN NIAGA KEPELABUHAN',
    keywords: ['KETATALAKSANAAN PELAYARAN', 'NIAGA KEPELABUHAN', 'KPNK']
  },
  {
    kode: 'TEK',
    value: 'D3 - TEKNIKA',
    keywords: ['TEKNIKA']
  },
  {
    kode: 'NAU',
    value: 'D3 - NAUTIKA',
    keywords: ['NAUTIKA']
  },
  {
    kode: 'TI',
    value: 'D3 - TEKNIK INFORMATIKA',
    keywords: ['D3 - TEKNIK INFORMATIKA', 'PROGRAM STUDI TEKNIK INFORMATIKA']
  },
  {
    kode: 'TK',
    value: 'D3 - TEKNIK KOMPUTER',
    keywords: ['D3 - TEKNIK KOMPUTER', 'PROGRAM STUDI TEKNIK KOMPUTER']
  },
  {
    kode: 'TIM',
    value: 'D4 - TEKNIK INFORMATIKA MULTIMEDIA',
    keywords: ['INFORMATIKA MULTIMEDIA', 'TIM']
  },
  {
    kode: 'TRK',
    value: 'D4 - TEKNOLOGI REKAYASA KOMPUTER',
    keywords: ['TEKNOLOGI REKAYASA KOMPUTER', 'REKAYASA KOMPUTER']
  },
  {
    kode: 'DPKS',
    value: 'D4 - DESAIN PRODUK KAYU DAN SERAT',
    keywords: ['DESAIN PRODUK KAYU', 'DPKS']
  },
  {
    kode: 'ABG',
    value: 'D4 - ARSITEKTUR BANGUNAN GEDUNG',
    keywords: ['ARSITEKTUR BANGUNAN GEDUNG', 'ABG']
  },
  {
    kode: 'POK',
    value: 'D3 - PETRO DAN OLEO KIMIA',
    keywords: ['PETRO DAN OLEO KIMIA', 'OLEO KIMIA', 'POK']
  },
  {
    kode: 'TKI',
    value: 'D4 - TEKNOLOGI KIMIA INDUSTRI',
    keywords: ['TEKNOLOGI KIMIA INDUSTRI', 'KIMIA INDUSTRI', 'TKI']
  },
  {
    kode: 'PPM',
    value: 'D3 - PERAWATAN DAN PERBAIKAN MESIN',
    keywords: ['PERAWATAN DAN PERBAIKAN MESIN', 'PPM']
  },
  {
    kode: 'TAB',
    value: 'D3 - TEKNIK ALAT BERAT',
    keywords: ['TEKNIK ALAT BERAT', 'ALAT BERAT', 'TAB']
  },
  {
    kode: 'TMPP',
    value: 'D4 - TEKNIK MESIN PRODUKSI DAN PERAWATAN',
    keywords: ['MESIN PRODUKSI DAN PERAWATAN', 'TMPP']
  },
  {
    kode: 'TL',
    value: 'D3 - TEKNIK LISTRIK',
    keywords: ['TEKNIK LISTRIK']
  },
  {
    kode: 'TRPE',
    value: 'D4 - TEKNOLOGI REKAYASA PEMBANGKIT ENERGI',
    keywords: ['PEMBANGKIT ENERGI', 'TRPE']
  }
];

document.addEventListener('DOMContentLoaded', async () => {
  const today = new Date().toISOString().split('T')[0];
  const dateInput = document.getElementById('inputTanggalUjian');
  if (dateInput) dateInput.value = today;

  initDynamicSesiListener();
  bersihkanTombolSemuaKelasStatik();

  await loadAntreanDariSupabase();
  await loadHistoriJadwalDariSupabase();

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
  let s = normalisasiTeks(val).replace(/\.0+$/, '');
  return s.replace(/\s+/g, '');
}

function bersihkanTombolSemuaKelasStatik() {
  const buttons = document.querySelectorAll('button, span, div');
  buttons.forEach(el => {
    if (el.innerText && el.innerText.includes('Semua Kelas')) {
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

function handleSelectFileClick() {
  const fileInput = document.getElementById('excelFileInput');
  if (fileInput) fileInput.click();
}

/* ============================================================================
 * HELPER PRODI, HEADER TABEL, BATAS TABEL KETAT, & FILTER STATUS NON-AKTIF
 * ============================================================================ */

function cariEntryProdiDariTeks(teks) {
  const upper = normalisasiTeks(teks).toUpperCase().replace(/[^A-Z0-9\s\-]/g, ' ').replace(/\s+/g, ' ');
  if (!upper) return null;

  for (const entry of PRODI_MAP) {
    if (upper === entry.value.toUpperCase()) return entry;
    if (entry.aliases && entry.aliases.some(a => upper === a.toUpperCase())) return entry;
  }

  for (const entry of PRODI_MAP) {
    for (const kw of entry.keywords) {
      const kwClean = kw.toUpperCase().replace(/[^A-Z0-9\s\-]/g, ' ').replace(/\s+/g, ' ').trim();
      if (!kwClean) continue;
      if (kwClean.length <= 5) {
        const re = new RegExp(`(^|[\\s\\-\\(\\)])${kwClean}([\\s\\-\\(\\)]|$)`);
        if (re.test(upper)) return entry;
      } else if (upper.includes(kwClean)) {
        return entry;
      }
    }
  }
  return null;
}

function deteksiProdiOtomatis(workbook, fileName, prodiDropdownValue) {
  // Jika user sudah memilih di dropdown, tetap hormati & normalisasi bila TRKBA tanpa kata TEKNOLOGI
  if (prodiDropdownValue) {
    const entry = cariEntryProdiDariTeks(prodiDropdownValue);
    return {
      kode: entry ? entry.kode : '',
      namaProdi: entry && entry.kode === 'TRKBA' ? entry.value : prodiDropdownValue,
      entry
    };
  }

  // 1. Pindai baris judul di sheet pertama s.d. ke-3 (sebelum header tabel)
  for (let s = 0; s < Math.min(workbook.SheetNames.length, 3); s++) {
    const ws = workbook.Sheets[workbook.SheetNames[s]];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
    const batasScan = Math.min(rows.length, 15);
    for (let r = 0; r < batasScan; r++) {
      const rowText = (rows[r] || []).map(c => normalisasiTeks(c)).filter(Boolean).join(' ');
      if (/PROGRAM\s*STUDI|PRODI|JURUSAN/i.test(rowText)) {
        const found = cariEntryProdiDariTeks(rowText);
        if (found) {
          return { kode: found.kode, namaProdi: found.value, entry: found };
        }
      }
    }
  }

  // 2. Fallback dari nama file (misal "D4 TRKBA.xlsx", "D4 TRKBG.xlsx", "D4 UPW.xlsx")
  const fileClean = String(fileName || '').replace(/\.[^.]+$/, '');
  const foundByFile = cariEntryProdiDariTeks(fileClean);
  if (foundByFile) {
    return { kode: foundByFile.kode, namaProdi: foundByFile.value, entry: foundByFile };
  }

  // 3. Fallback dari nama sheet pertama
  if (workbook.SheetNames.length > 0) {
    const foundBySheet = cariEntryProdiDariTeks(workbook.SheetNames[0]);
    if (foundBySheet) {
      return { kode: foundBySheet.kode, namaProdi: foundBySheet.value, entry: foundBySheet };
    }
  }

  return null;
}

function sinkronkanDropdownProdi(deteksiProdi) {
  const selectProdi = document.getElementById('selectProdi');
  if (!selectProdi || !deteksiProdi) return;

  const kandidat = [deteksiProdi.namaProdi];
  if (deteksiProdi.entry && Array.isArray(deteksiProdi.entry.aliases)) {
    kandidat.push(...deteksiProdi.entry.aliases);
  }

  const options = Array.from(selectProdi.options);
  for (const val of kandidat) {
    const opt = options.find(o => o.value.toUpperCase() === val.toUpperCase());
    if (opt) {
      selectProdi.value = opt.value;
      return;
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

function ekstrakInfoJudulBlok(rows, startRowIdx, endRowIdx, sheetName) {
  let infoText = '';
  for (let r = Math.max(0, startRowIdx); r < Math.min(rows.length, endRowIdx); r++) {
    const joined = (rows[r] || []).slice(0, 18).map(c => normalisasiTeks(c)).filter(Boolean).join(' ');
    if (/SEMESTER|KELAS|DAFTAR\s+HADIR/i.test(joined)) {
      infoText += ' ' + joined;
    }
  }
  infoText = infoText.replace(/\s+/g, ' ').trim();

  // Cari label huruf kelas (misal "I B" -> "B", "IV A" -> "A", "IVB" -> "B", "VI A" -> "A")
  let hurufKelas = '';
  const mKelas = infoText.match(/SEMESTER\s+(?:GANJIL|GENAP)?\s*(?:[IVX]+|\d+)\s*([A-Z])\b/i);
  if (mKelas) {
    hurufKelas = mKelas[1].toUpperCase();
  }

  // Ambil angka semester (prioritaskan angka di nama sheet jika sheet berupa '2', '4', '6', '8' atau '2AB')
  let semester = null;
  const mSheetAngka = String(sheetName || '').match(/^\s*(\d{1,2})/);
  if (mSheetAngka) {
    semester = parseInt(mSheetAngka[1], 10);
  } else {
    const mSemRoman = infoText.match(/SEMESTER\s+(?:GANJIL|GENAP)?\s*([IVX]+)\b/i);
    const mSemNum = infoText.match(/SEMESTER\s+(?:GANJIL|GENAP)?\s*(\d{1,2})\b/i);
    if (mSemNum) semester = parseInt(mSemNum[1], 10);
    else if (mSemRoman) semester = romanToInt(mSemRoman[1]);
  }

  return { infoText, hurufKelas, semester };
}

function buatNamaKelasSingleTabel(sheetName, kodeProdi, namaKelasManual, jumlahSheetTotal) {
  // Jika file cuma 1 sheet dan user mengisi nama kelas manual, pakai input manual
  if (jumlahSheetTotal === 1 && namaKelasManual) {
    return namaKelasManual.toUpperCase();
  }

  const base = normalisasiTeks(sheetName).toUpperCase();
  if (!kodeProdi) return base;

  const kodeUpper = kodeProdi.toUpperCase();
  const reKode = new RegExp(`(^|[\\s\\-])${kodeUpper}([\\s\\-]|$)`);
  // UPW ('1A UPW') sudah mengandung 'UPW' -> tidak ditambah ulang
  if (reKode.test(base)) {
    return base;
  }

  // TRKBA ('2', '4', '6', '8') -> '2 TRKBA', '4 TRKBA', '6 TRKBA', '8 TRKBA'
  return `${base} ${kodeUpper}`.trim();
}

function buatNamaKelasMultiTabel(sheetName, kodeProdi, infoBlok, idxTabel, totalTabel) {
  const sheetUpper = normalisasiTeks(sheetName).toUpperCase();
  const mAngka = sheetUpper.match(/^(\d+)/);
  const angkaSem = mAngka ? mAngka[1] : (infoBlok.semester ? String(infoBlok.semester) : '');

  // Ambil huruf kelas dari judul blok (misal di TRKBG sheet 2AB: tabel 1 judulnya "I B", tabel 2 "I A")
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
  const reKode = new RegExp(`(^|[\\s\\-])${kodeUpper}([\\s\\-]|$)`);
  return reKode.test(dasar) ? dasar.trim() : `${dasar} ${kodeUpper}`.trim();
}

function isSelHeaderNama(teksUpper) {
  return /^(NAMA(\s+(MAHASISWA|MHS|LENGKAP|PESERTA))?|STUDENT\s*NAME)$/.test(teksUpper);
}

function isSelHeaderNim(teksUpper) {
  return /^(NIM|NPM|NO\.?\s*INDUK(\s*MAHASISWA)?|NOMOR\s*INDUK(\s*MAHASISWA)?)$/.test(teksUpper);
}

function isSelHeaderNo(teksUpper) {
  return /^(NO|NO\.|NOMOR|NUMBER)$/.test(teksUpper);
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

  // Harus ada kolom NAMA dan kolom NIM yang berdekatan di satu tabel (jarak wajar <= 6 kolom)
  if (colNama !== -1 && colNim !== -1 && colNama !== colNim && Math.abs(colNama - colNim) <= 6) {
    return {
      colNo: colNo !== -1 && colNo < Math.min(colNama, colNim) ? colNo : -1,
      colNama,
      colNim
    };
  }
  return null;
}

/**
 * Menghitung batas kolom kiri-kanan tabel secara KETAT (colStart..colEnd)
 * dengan menggabungkan isi baris header, sub-header (headerRow+1), dan merge cell di area header.
 * Berhenti otomatis jika ada celah >= 2 kolom kosong sehingga kotak data nyasar di kolom jauh (misal AA..AE)
 * TIDAK PERNAH masuk cakupan tabel.
 */
function hitungBatasKolomTabel(rows, headerRowIdx, colInfo, worksheet) {
  const headerRow = rows[headerRowIdx] || [];
  const subRow = rows[headerRowIdx + 1] || [];
  const merges = (worksheet && Array.isArray(worksheet['!merges'])) ? worksheet['!merges'] : [];

  const occupied = new Set();
  const maxScanCol = Math.max(headerRow.length, subRow.length, colInfo.colNama + 1, colInfo.colNim + 1);

  for (let c = 0; c < maxScanCol; c++) {
    if (normalisasiTeks(headerRow[c]) !== '') occupied.add(c);
    // Hanya gabungkan sub-header jika memang baris nomor pertemuan / sub-label header
    const subVal = normalisasiTeks(subRow[c]);
    if (subVal !== '' && !/^\d{6,15}$/.test(normalisasiNim(subVal))) {
      occupied.add(c);
    }
  }

  // Perluas kolom yang tercakup merge pada baris header atau sub-header (contoh D9:P9 "PERTEMUAN")
  for (const m of merges) {
    if (!m || !m.s || !m.e) continue;
    if (m.s.r <= headerRowIdx + 1 && m.e.r >= headerRowIdx) {
      // Hanya merge yang masih bertetangga dengan area tabel header
      if (m.s.c <= Math.max(colInfo.colNama, colInfo.colNim) + 3) {
        for (let c = m.s.c; c <= m.e.c; c++) {
          occupied.add(c);
        }
      }
    }
  }

  // Pastikan anchor inti tabel selalu terhitung
  const anchorLeft = colInfo.colNo !== -1 ? colInfo.colNo : Math.min(colInfo.colNama, colInfo.colNim);
  const anchorRight = Math.max(colInfo.colNama, colInfo.colNim);
  for (let c = anchorLeft; c <= anchorRight; c++) occupied.add(c);

  let colStart = anchorLeft;
  // Cek apakah tepat 1 kolom di sebelah kiri colNama ada kolom NO yang tidak terlabel "NO" (misal sheet 7C UPW berlabel "7")
  if (colInfo.colNo === -1 && colStart > 0 && occupied.has(colStart - 1)) {
    const labelKiri = normalisasiTeks(headerRow[colStart - 1]);
    if (labelKiri.length <= 5 && /^\d*\.?$/.test(labelKiri)) {
      colStart = colStart - 1;
    }
  }

  // Ekspansi ke kanan, berhenti begitu bertemu celah >= 2 kolom kosong berturut-turut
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
    /^(KETUA\s*KELAS|WALI\s*KELAS|KAPRODI|DOSEN|PENGASUH|MATA\s*KULIAH|KETERANGAN|CATATAN|TOTAL|JUMLAH|NIM)$/.test(namaUpper)
  ) {
    return false;
  }
  return true;
}

/**
 * Deteksi semua header tabel utama pada worksheet:
 * 1. Abaikan header mini nyasar yang letaknya jauh di samping tabel utama (selisih colNama > 3).
 * 2. Abaikan header ganda/duplikat yang muncul tepat setelah header lain tanpa adanya satupun
 *    baris mahasiswa valid di antaranya (menangani anomali sheet '6' di D4 TRKBA.xlsx!).
 */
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

  // Anchor ke header tabel pertama yang benar-benar memiliki mahasiswa di bawahnya
  let primary = null;
  for (const h of kandidat) {
    let punyaMhs = false;
    const batasCek = Math.min(rows.length, h.rowIdx + 15);
    for (let r = h.rowIdx + 1; r < batasCek; r++) {
      if (isBarisMahasiswaValid(rows[r], h.colNama, h.colNim)) {
        punyaMhs = true;
        break;
      }
    }
    if (punyaMhs) {
      primary = h;
      break;
    }
  }
  if (!primary) return [];

  const hasilHeader = [primary];

  for (const h of kandidat) {
    if (h.rowIdx <= primary.rowIdx) continue;

    // Filter 1: tolak mini-header nyasar di luar poros kolom tabel utama
    if (Math.abs(h.colNama - primary.colNama) > 3 || Math.abs(h.colNim - primary.colNim) > 3) {
      continue;
    }

    // Filter 2: tolak header duplikat/nyasar apabila di antara header sebelumnya dan h
    // tidak terdapat satu pun baris mahasiswa valid (kasus sheet '6' D4 TRKBA baris 9 vs baris 11)
    const prev = hasilHeader[hasilHeader.length - 1];
    let adaMhsDiAntara = false;
    for (let r = prev.rowIdx + 1; r < h.rowIdx; r++) {
      if (isBarisMahasiswaValid(rows[r], prev.colNama, prev.colNim)) {
        adaMhsDiAntara = true;
        break;
      }
    }
    if (!adaMhsDiAntara) {
      continue;
    }

    hasilHeader.push(h);
  }

  return hasilHeader;
}

/**
 * Mengecek apakah baris ini merupakan batas footer/tanda tangan/header baru di akhir tabel.
 * Dipisahkan sisi kiri (colStart..colNim) vs kanan (colNim+1..colEnd) supaya teks template
 * kolom Q ("1.Mata Kuliah :", "Pengasuh :", "Absen : A = ...") TIDAK pernah memutus tabel lebih awal.
 */
function deteksiBatasFooterTabel(row, header) {
  if (!row) return false;

  const kiriParts = [];
  for (let c = header.colStart; c <= Math.min(header.colNim, header.colEnd); c++) {
    const t = normalisasiTeks(row[c]);
    if (t) kiriParts.push(t);
  }
  const teksKiri = kiriParts.join(' ').toUpperCase();

  if (teksKiri) {
    if (
      /^(KETERANGAN\b|CATATAN\b|DIKUMPUL\s+DI|PALING\s+LAMBAT|KETUA\s+KELAS\b|WALI\s+KELAS\b|KAPRODI\b|KOORDINATOR\b|DOSEN\s+PENGAMPU\b|MENGETAHUI\b|FM\-POLNES\b|POLITEKNIK\s+NEGERI\s+SAMARINDA\b|JURUSAN\s+|PROGRAM\s+STUDI\s+|DAFTAR\s+HADIR\s+|TAHUN\s+AKADEMIK\b|TOTAL\b|JUMLAH\s+MAHASISWA\b|A\s*=\s*ALPA\b|I\s*=\s*IJ?IN\b|S\s*=\s*SAKIT\b|NIP\s*[:.])/.test(teksKiri)
    ) {
      return true;
    }
  }

  const kananParts = [];
  for (let c = header.colNim + 1; c <= header.colEnd; c++) {
    const t = normalisasiTeks(row[c]);
    if (t) kananParts.push(t);
  }
  const teksKanan = kananParts.join(' ').toUpperCase();

  if (teksKanan) {
    if (/\b(KETUA\s+KELAS|WALI\s+KELAS|KAPRODI|MENGETAHUI|DIKUMPUL\s+DI|PALING\s+LAMBAT|NIP\s*[:.])\b/.test(teksKanan)) {
      return true;
    }
  }

  return false;
}

/**
 * Membersihkan teks template formulir statis di kolom non-nama (misal kolom Q KETERANGAN)
 * sebelum diuji kata kunci status non-aktif.
 */
function bersihkanTeksTemplateKeterangan(teks) {
  return normalisasiTeks(teks)
    .replace(/\d*\s*\.?\s*mata\s*kuliah\s*:?.*$/i, '')
    .replace(/\bmateri\s*:?.*$/i, '')
    .replace(/\bpengasuh\s*:?.*$/i, '')
    .replace(/\bparaf\s*:?.*$/i, '')
    .replace(/\babsen\s*:\s*a\s*=.*$/i, '')
    .replace(/[….]+/g, ' ')
    .replace(/_+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Mendeteksi apakah mahasiswa pada baris tabel berstatus non-aktif (mengundurkan diri,
 * termasuk typo "Mengudurkan Diri", DO, cuti, keluar, pindah, meninggal, dll.).
 * Hanya memindai sel di dalam [header.colStart .. header.colEnd].
 * Huruf absensi tunggal ('A', 'I', 'S', 'H') dan nama biasa (misal 'Dodi') aman dari false positive.
 */
function cekStatusNonAktifMahasiswa(row, header, worksheet, rowIdx) {
  if (!row) return null;

  // Pola eksplisit yang aman untuk kolom NAMA maupun kolom status lain (mencakup typo "Mengudurkan Diri")
  const regexEksplisit = /\b(mengu?n?dur\w*(?:\s+diri)?|undur\s+diri|mund(?:ur|\.?)\s+diri|drop\s*out|resign|non[\s\-]*aktif|tidak\s*aktif|berhenti\s*(?:kuliah|studi)?|diberhentikan|meninggal(?:\s*dunia)?|wafat|almarhum(?:ah)?|pindah\s*(?:prodi|kelas|jurusan|kampus|universitas|kuliah)?|mutasi|cuti(?:\s*(?:akademik|kuliah|studi))?)\b/i;

  // Pola singkatan khusus bila ditulis dalam tanda kurung pada kolom NAMA, misal: "BUDI (DO)"
  const regexSingkatanDalamKurung = /\(\s*(?:d\.?\s*o\.?|md|m\.d\.|na|alm\.?|almh\.?)\s*\)/i;

  // Pola tambahan khusus kolom di luar NO, NAMA, NIM (contoh merged PERTEMUAN D..P atau KETERANGAN Q)
  const regexKolomStatus = /\b(d\.?\s*o\.?|md|m\.d\.|keluar|pindah|cuti|resign|non[\s\-]*aktif|tidak\s*aktif|berhenti|batal|gugur|almarhum(?:ah)?|alm\.?|almh\.?|wafat|meninggal|mutasi|diberhentikan)\b/i;

  // 1. Cek kolom NAMA
  const namaTeks = normalisasiTeks(row[header.colNama]);
  const mNama = namaTeks.match(regexEksplisit) || namaTeks.match(regexSingkatanDalamKurung);
  if (mNama) {
    return mNama[0].trim();
  }

  // 2. Cek semua kolom lain di dalam batas tabel (kecuali NO & NIM)
  for (let c = header.colStart; c <= header.colEnd; c++) {
    if (c === header.colNo || c === header.colNama || c === header.colNim) continue;
    const raw = normalisasiTeks(row[c]);
    if (!raw) continue;

    // Abaikan angka pertemuan / kode absensi tunggal (A, I, S, H, V, X, -)
    if (/^(\d+(\.\d+)?|[AISHVX✓✔\-–—]+)$/i.test(raw)) continue;

    const bersih = bersihkanTeksTemplateKeterangan(raw);
    if (!bersih) continue;

    const mStatus = bersih.match(regexEksplisit) || bersih.match(regexKolomStatus);
    if (mStatus) {
      return bersih.length <= 40 ? bersih : mStatus[0].trim();
    }
  }

  // 3. Cek opsional strikethrough (coret) pada sel nama bila tersedia di objek worksheet SheetJS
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

    // Lewati baris sub-header angka pertemuan (misal row 10: 1..13) tepat 1 baris setelah header
    if (r === header.rowIdx + 1) {
      const teksNamaSub = normalisasiTeks(row[header.colNama]);
      const teksNimSub = normalisasiTeks(row[header.colNim]);
      if (!teksNamaSub && !teksNimSub) {
        continue;
      }
    }

    // Stop seketika jika sudah masuk blok footer / tanda tangan di dalam tabel
    if (deteksiBatasFooterTabel(row, header)) {
      break;
    }

    // Cek kekosongan kolom inti tabel (NO, NAMA, NIM)
    const noVal = colNoCheck !== -1 ? normalisasiTeks(row[colNoCheck]) : '';
    const namaVal = normalisasiTeks(row[header.colNama]);
    const nimVal = normalisasiTeks(row[header.colNim]);

    if (!noVal && !namaVal && !nimVal) {
      if (mahasiswa.length > 0 || dilewatiNonAktif.length > 0) {
        emptyStreak++;
        // Stop bila ada jeda >= 3 baris kosong beruntun setelah data tabel dimulai
        if (emptyStreak >= 3) break;
      }
      continue;
    } else {
      emptyStreak = 0;
    }

    if (!isBarisMahasiswaValid(row, header.colNama, header.colNim)) {
      continue;
    }

    const nimClean = normalisasiNim(row[header.colNim]);
    const namaClean = namaVal.toUpperCase();

    // Cegah duplikat NIM di dalam 1 tabel kelas yang sama
    if (seenNimDalamKelas.has(nimClean)) {
      continue;
    }
    seenNimDalamKelas.add(nimClean);

    // Filter status non-aktif (mengundurkan diri / mengudurkan diri / DO / cuti / dll.)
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
 * VALIDASI KELAYAKAN UPLOAD KELAS (LOGIKA ASLI DIPERTAHANKAN UTUH)
 * ============================================================================ */

async function validasiKelayakanUploadKelas(namaKelasUpper, daftarNim) {
  // 1. Cek apakah kelas masih berada di antrean_mahasiswa (belum dikunci)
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

  // 2. Cek apakah salah satu NIM masih berada di antrean dengan nama kelas berbeda
  if (daftarNim.length > 0) {
    const { data: antreanNim } = await window.supabaseClient
      .from('antrean_mahasiswa')
      .select('nim, nama_kelas')
      .in('nim', daftarNim);

    if (antreanNim && antreanNim.length > 0) {
      return {
        boleh: false,
        pesan: `[DITOLAK] Sebanyak ${antreanNim.length} mahasiswa di file ini (contoh NIM: ${antreanNim[0].nim}) masih berada di antrean kelas "${antreanNim[0].nama_kelas}"!`
      };
    }
  }

  // 3. Cek apakah kelas sudah pernah dijadwalkan di jadwal_log
  const { data: historiJadwal, error: errJadwal } = await window.supabaseClient
    .from('jadwal_log')
    .select('id, jenis_tes, tanggal, sesi, nama_kelas, status')
    .ilike('nama_kelas', `%${namaKelasUpper}%`)
    .order('id', { ascending: false });

  if (errJadwal) throw errJadwal;

  // Juga cek lewat peserta_ujian berdasarkan NIM
  let jadwalTerkaitPeserta = [];
  if (daftarNim.length > 0) {
    const { data: pesertaExisting } = await window.supabaseClient
      .from('peserta_ujian')
      .select('jadwal_id, nim, nama_kelas')
      .in('nim', daftarNim);

    if (pesertaExisting && pesertaExisting.length > 0) {
      const jadwalIds = [...new Set(pesertaExisting.map(p => p.jadwal_id).filter(Boolean))];
      if (jadwalIds.length > 0) {
        const { data: jadwalByNim } = await window.supabaseClient
          .from('jadwal_log')
          .select('id, jenis_tes, tanggal, sesi, nama_kelas, status')
          .in('id', jadwalIds)
          .order('id', { ascending: false });
        jadwalTerkaitPeserta = jadwalByNim || [];
      }
    }
  }

  const mapJadwal = new Map();
  [...(historiJadwal || []), ...jadwalTerkaitPeserta].forEach(j => {
    if (j && j.id) mapJadwal.set(j.id, j);
  });
  const semuaJadwalTerkait = Array.from(mapJadwal.values());

  if (semuaJadwalTerkait.length === 0) {
    return { boleh: true };
  }

  // 4. Pastikan jadwal terakhir sudah selesai pencocokan & masuk Rekapan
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
              r.skor_sspect !== null && r.skor_sspect !== undefined && r.skor_sspect !== '' ||
              r.sspect !== null && r.sspect !== undefined && r.sspect !== '' ||
              r.total_score !== null && r.total_score !== undefined && r.total_score !== ''
            );
          }
          return (
            r.skor_toefl !== null && r.skor_toefl !== undefined && r.skor_toefl !== '' ||
            r.toefl !== null && r.toefl !== undefined && r.toefl !== '' ||
            r.skor_latihan !== null && r.skor_latihan !== undefined && r.skor_latihan !== '' ||
            r.total_score !== null && r.total_score !== undefined && r.total_score !== ''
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
        `[DITOLAK] Kelas "${jadwalTerakhir.nama_kelas}" sudah dijadwalkan pada ${jadwalTerakhir.tanggal} (${jadwalTerakhir.sesi} - ${jadwalTerakhir.jenis_tes}, status: ${statusJadwal}) dan BELUM melalui proses pencocokan hingga masuk ke Rekapan!\n\n` +
        `Selesaikan proses pencocokan hasil test (${jadwalTerakhir.jenis_tes}) hingga data masuk ke Rekapan terlebih dahulu sebelum menjadwalkan ulang kelas ini.`
    };
  }

  return { boleh: true };
}

/* ============================================================================
 * UPLOAD EXCEL UNIVERSAL (SINGLE-TABEL, MULTI-SHEET, MULTI-TABEL)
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

      // Deteksi otomatis Program Studi jika dropdown belum dipilih
      const deteksiProdi = deteksiProdiOtomatis(workbook, file.name, prodiDropdownVal);
      if (!deteksiProdi || !deteksiProdi.namaProdi) {
        alert("Program Studi tidak terdeteksi otomatis. Harap pilih 'Program Studi' terlebih dahulu sebelum memilih file Excel!");
        resetInputForm();
        return;
      }

      // Sinkronkan pilihan dropdown agar terlihat di UI
      if (!prodiDropdownVal) {
        sinkronkanDropdownProdi(deteksiProdi);
      }

      const programStudiFinal = deteksiProdi.namaProdi;
      const kodeProdi = deteksiProdi.kode || '';
      const jumlahSheetTotal = workbook.SheetNames.length;

      // Parse seluruh sheet & seluruh blok tabel di dalamnya
      const hasilKelasList = [];
      const semuaNonAktif = [];

      for (const sheetName of workbook.SheetNames) {
        const ws = workbook.Sheets[sheetName];
        if (!ws) continue;

        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
        if (!rows || rows.length === 0) continue;

        const headers = deteksiSemuaHeaderTabel(rows, ws);
        if (headers.length === 0) continue;

        const isMultiTabel = headers.length > 1;

        for (let idx = 0; idx < headers.length; idx++) {
          const h = headers[idx];
          const prevBoundary = idx === 0 ? 0 : headers[idx - 1].rowIdx + 1;
          const endRowExclusive = idx < headers.length - 1 ? headers[idx + 1].rowIdx : rows.length;

          const infoBlok = ekstrakInfoJudulBlok(rows, prevBoundary, h.rowIdx, sheetName);
          const namaKelas = isMultiTabel
            ? buatNamaKelasMultiTabel(sheetName, kodeProdi, infoBlok, idx, headers.length)
            : buatNamaKelasSingleTabel(sheetName, kodeProdi, namaKelasManual, jumlahSheetTotal);

          const { mahasiswa, dilewatiNonAktif } = ekstrakMahasiswaDariBlokTabel(
            rows,
            h,
            endRowExclusive,
            ws,
            namaKelas,
            programStudiFinal
          );

          if (dilewatiNonAktif.length > 0) {
            semuaNonAktif.push(...dilewatiNonAktif);
          }

          if (mahasiswa.length > 0) {
            hasilKelasList.push({
              nama_kelas: namaKelas,
              sheet: sheetName,
              mode: isMultiTabel ? 'MULTI_TABEL' : 'SINGLE_TABEL',
              semester: infoBlok.semester,
              mahasiswa
            });
          }
        }
      }

      if (hasilKelasList.length === 0) {
        alert("Tidak ada data mahasiswa valid di dalam tabel Excel ini. Pastikan tabel memiliki header 'NAMA MAHASISWA' dan 'NIM'.");
        resetInputForm();
        return;
      }

      // Cek apakah ada NIM yang muncul di lebih dari 1 kelas dalam file yang sama (hanya untuk info admin)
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

      // Validasi kelayakan per kelas (logika lama validasiKelayakanUploadKelas tetap aktif)
      const payloadTotal = [];
      const kelasBerhasil = [];
      const kelasDitolak = [];

      for (const kls of hasilKelasList) {
        const daftarNim = kls.mahasiswa.map(m => m.nim);
        const cek = await validasiKelayakanUploadKelas(kls.nama_kelas.toUpperCase(), daftarNim);
        if (!cek.boleh) {
          kelasDitolak.push(`• ${kls.nama_kelas}: ${cek.pesan.replace(/^\[DITOLAK\]\s*/, '')}`);
          continue;
        }
        kelasBerhasil.push(kls);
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
        resetInputForm();
        return;
      }

      const { error } = await window.supabaseClient
        .from('antrean_mahasiswa')
        .insert(payloadTotal);

      if (error) throw error;

      // Ringkasan transparan untuk admin
      const barisRingkasan = [
        `Berhasil mengunggah ${payloadTotal.length} mahasiswa aktif dari ${kelasBerhasil.length} kelas.`,
        `Program Studi: ${programStudiFinal}`,
        '',
        'Rincian kelas masuk antrean:',
        ...kelasBerhasil.map(k => `• ${k.nama_kelas}: ${k.mahasiswa.length} mhs`)
      ];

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
      if (selectProdi) selectProdi.value = '';
      resetInputForm();

      await loadAntreanDariSupabase();
    } catch (err) {
      alert("Gagal membaca atau mengunggah file Excel: " + err.message);
      resetInputForm();
    }
  };
  reader.readAsArrayBuffer(file);
}

/* ============================================================================
 * ANTREAN, FILTER KELAS, KUNCI SESI, HISTORI, & PDF (LOGIKA ASLI UTUH)
 * ============================================================================ */

async function loadAntreanDariSupabase() {
  try {
    const { data, error } = await window.supabaseClient
      .from('antrean_mahasiswa')
      .select('*')
      .order('id', { ascending: true });

    if (error) throw error;

    uploadedMahasiswaList = data || [];

    const kelasSet = [...new Set(uploadedMahasiswaList.map(m => m.nama_kelas))];
    if (!kelasSet.includes(selectedKelasFilter)) {
      selectedKelasFilter = kelasSet.length > 0 ? kelasSet[0] : '';
    }

    renderFilterKelasButtons();
    renderTabelAntrean();
    bersihkanTombolSemuaKelasStatik();
  } catch (err) {
    console.error("Gagal memuat antrean:", err);
  }
}

function renderFilterKelasButtons() {
  const container = document.getElementById('filterKelasContainer');
  if (!container) return;

  const kelasSet = [...new Set(uploadedMahasiswaList.map(m => m.nama_kelas))];

  if (kelasSet.length === 0) {
    container.innerHTML = '';
    return;
  }

  let html = '';
  kelasSet.forEach(k => {
    const count = uploadedMahasiswaList.filter(m => m.nama_kelas === k).length;
    const isActive = selectedKelasFilter === k;
    const kHtml = escapeHtml(k);
    const kJs = escapeJsAttr(k);
    html += `
      <div class="inline-flex items-center rounded-lg overflow-hidden ${isActive ? 'bg-polnes-main text-white shadow-sm' : 'bg-slate-100 text-slate-600'}">
        <button onclick="filterKelas('${kJs}')" class="px-3 py-1.5 text-xs font-bold transition-all ${isActive ? 'hover:bg-emerald-600' : 'hover:bg-slate-200'}">${kHtml} (${count})</button>
        <button onclick="hapusKelasDariAntrean('${kJs}')" title="Hapus kelas ${kHtml} dari antrean" class="px-2 py-1.5 text-xs font-bold transition-all ${isActive ? 'hover:bg-rose-600 border-l border-white/25' : 'hover:bg-rose-500 hover:text-white border-l border-slate-200'}">×</button>
      </div>
    `;
  });

  container.innerHTML = html;
}

function filterKelas(namaKelas) {
  selectedKelasFilter = namaKelas;
  renderFilterKelasButtons();
  renderTabelAntrean();
}

async function hapusKelasDariAntrean(namaKelas) {
  if (!confirm(`Yakin ingin menghapus seluruh mahasiswa kelas "${namaKelas}" dari antrean?`)) return;

  try {
    const { error } = await window.supabaseClient
      .from('antrean_mahasiswa')
      .delete()
      .eq('nama_kelas', namaKelas);

    if (error) throw error;

    alert(`Kelas "${namaKelas}" berhasil dihapus dari antrean.`);
    await loadAntreanDariSupabase();
  } catch (err) {
    alert("Gagal menghapus kelas dari antrean: " + err.message);
  }
}

function renderTabelAntrean() {
  const tbody = document.getElementById('tabelAntreanMhsBody');
  const statusText = document.getElementById('antreanStatusText');
  if (!tbody) return;

  const kelasSet = [...new Set(uploadedMahasiswaList.map(m => m.nama_kelas))];
  if (!kelasSet.includes(selectedKelasFilter)) {
    selectedKelasFilter = kelasSet.length > 0 ? kelasSet[0] : '';
  }

  const filteredList = uploadedMahasiswaList.filter(m => m.nama_kelas === selectedKelasFilter);

  if (statusText) {
    statusText.innerText = filteredList.length > 0
      ? `Menampilkan antrean untuk kelas: ${selectedKelasFilter} (${filteredList.length} orang).`
      : 'Belum ada data mahasiswa dalam antrean.';
  }

  if (filteredList.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="px-4 py-8 text-center text-slate-400 text-xs italic">Belum ada data mahasiswa dalam antrean. Silakan upload file Excel di atas.</td></tr>`;
    return;
  }

  let tableHtml = '';
  filteredList.forEach((mhs, idx) => {
    const autoMeja = `STUDENT${String(idx + 1).padStart(2, '0')}`;

    tableHtml += `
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
  });

  tbody.innerHTML = tableHtml;
}

function toggleSelectAllMhs(masterCheckbox) {
  const checkboxes = document.querySelectorAll('.mhs-checkbox');
  checkboxes.forEach(cb => cb.checked = masterCheckbox.checked);
}

// --- KUNCI SESI DENGAN VALIDASI KETAT (LAB & SESI SUDAH TERPAKAI PADA TANGGAL TERSEBUT) ---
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

  try {
    const { data: sesiAktifList, error: checkErr } = await window.supabaseClient
      .from('jadwal_log')
      .select('*')
      .eq('tanggal', tanggal)
      .eq('sesi', sesi);

    if (checkErr) throw checkErr;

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

    const kelasUnik = [...new Set(mahasiswaTerpilih.map(m => m.nama_kelas))].join(', ');

    if (!confirm(`Yakin ingin mengunci ${jumlahDipilih} mahasiswa ke sesi ${sesi} (${ruangLabDipilih}) untuk kelas ${kelasUnik}?`)) {
      return;
    }

    const { data: jadwalData, error: jadwalErr } = await window.supabaseClient
      .from('jadwal_log')
      .insert([{
        jenis_tes: jenisTes,
        tanggal: tanggal,
        sesi: sesi,
        ruang_lab: ruangLabDipilih,
        nama_kelas: kelasUnik,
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
      nama_kelas: m.nama_kelas,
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

    alert("Sesi ujian berhasil dikunci dan disimpan ke database!");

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

    alert("Antrean berhasil dibersihkan.");
    await loadAntreanDariSupabase();
  } catch (err) {
    alert("Gagal menghapus antrean: " + err.message);
  }
}

async function loadHistoriJadwalDariSupabase() {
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
            <button onclick="hapusHistoriJadwal(${Number(item.id)})" class="px-2 py-1.5 bg-slate-200 hover:bg-rose-500 hover:text-white text-slate-600 rounded-lg text-[10px] transition-all">
              <i class="ri-delete-bin-line"></i>
            </button>
          </div>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    console.error("Gagal memuat histori jadwal:", err);
  }
}

async function hapusHistoriJadwal(id) {
  if (!confirm("Hapus histori sesi ini? Peserta di dalam sesi ini juga akan dihapus.")) return;

  try {
    await window.supabaseClient.from('peserta_ujian').delete().eq('jadwal_id', id);
    const { error } = await window.supabaseClient.from('jadwal_log').delete().eq('id', id);

    if (error) throw error;

    await loadHistoriJadwalDariSupabase();
    alert("Histori berhasil dihapus.");
  } catch (err) {
    alert("Gagal menghapus: " + err.message);
  }
}

// --- GENERATE BERITA ACARA PDF (1 HALAMAN PENUH) ---
async function bukaPreviewPDF(jadwalId) {
  try {
    const { data: jadwalData } = await window.supabaseClient
      .from('jadwal_log')
      .select('*')
      .eq('id', jadwalId)
      .single();

    const { data: pesertaData } = await window.supabaseClient
      .from('peserta_ujian')
      .select('*')
      .eq('jadwal_id', jadwalId)
      .order('id_meja', { ascending: true });

    if (!jadwalData || !pesertaData) {
      alert("Data sesi tidak ditemukan.");
      return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('p', 'mm', 'a4');

    try {
      doc.addImage('./img/polnes.png', 'PNG', 15, 8, 16, 16);
    } catch (err) {}

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text("KEMENTERIAN PENDIDIKAN, KEBUDAYAAN, RISET, DAN TEKNOLOGI", 105, 10, { align: "center" });
    doc.setFontSize(11);
    doc.text("POLITEKNIK NEGERI SAMARINDA", 105, 14, { align: "center" });

    doc.setFontSize(9);
    doc.text("UNIT PENGELOLA AKADEMIK (UPA) BAHASA", 105, 18, { align: "center" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.text("Jl. Cipto Mangunkusumo Kampus Gunung Lipan Samarinda 75131", 105, 22, { align: "center" });

    doc.setLineWidth(0.3);
    doc.line(15, 24, 195, 24);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.text("BERITA ACARA & DAFTAR HADIR PELAKSANAAN UJIAN", 105, 29, { align: "center" });
    doc.setFontSize(8.5);
    doc.text(`JENIS TES: ${String(jadwalData.jenis_tes || '').toUpperCase()}`, 105, 33, { align: "center" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    const startY = 38;
    doc.text(`Hari / Tanggal : ${jadwalData.tanggal}`, 20, startY);
    doc.text(`Ruang Lab      : ${jadwalData.ruang_lab}`, 120, startY);

    doc.text(`Waktu Sesi     : ${jadwalData.sesi}`, 20, startY + 4.5);
    doc.text(`Kelas Peserta  : ${jadwalData.nama_kelas}`, 120, startY + 4.5);

    const tableRows = pesertaData.map((p, index) => [
      index + 1,
      p.nim,
      p.nama,
      p.program_studi || '-',
      p.id_meja,
      ""
    ]);

    const autoTableFn = doc.autoTable || window.jspdf.jsAutoTable;

    if (typeof autoTableFn === 'function') {
      doc.autoTable({
        startY: startY + 8,
        head: [["NO", "NIM", "NAMA MAHASISWA", "PRODI", "ID MEJA", "TANDA TANGAN"]],
        body: tableRows,
        theme: 'grid',
        headStyles: {
          fillColor: [16, 195, 93],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'center',
          fontSize: 7.5,
          cellPadding: 1.2
        },
        columnStyles: {
          0: { cellWidth: 8, halign: 'center' },
          1: { cellWidth: 24, halign: 'center' },
          2: { cellWidth: 52 },
          3: { cellWidth: 42, fontSize: 6.5 },
          4: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
          5: { cellWidth: 36 }
        },
        styles: {
          fontSize: 7.5,
          cellPadding: 0.9
        }
      });
    } else {
      throw new Error("Library autoTable tidak terdeteksi.");
    }

    const finalY = doc.lastAutoTable ? doc.lastAutoTable.finalY + 4 : startY + 45;

    doc.setFontSize(8.5);
    doc.text("Samarinda, " + new Date().toLocaleDateString('id-ID'), 140, finalY);
    doc.text("Pengawas Ujian,", 140, finalY + 3.5);

    doc.setFont("helvetica", "bold");
    doc.text("(_________________________)", 130, finalY + 16);

    const pdfBlob = doc.output('blob');
    const pdfUrl = URL.createObjectURL(pdfBlob);

    const iframe = document.getElementById('pdfPreviewIframe');
    const modal = document.getElementById('pdfPreviewModal');

    if (iframe && modal) {
      iframe.src = pdfUrl;
      modal.classList.remove('hidden');

      document.getElementById('btnActionDownload').onclick = () => {
        doc.save(`Berita_Acara_${jadwalData.jenis_tes}_${jadwalData.tanggal}.pdf`);
      };
      document.getElementById('btnActionPrint').onclick = () => {
        iframe.contentWindow.print();
      };
    }
  } catch (err) {
    alert("Gagal membuat dokumen PDF: " + err.message);
  }
}

function tutupPreviewPDF() {
  const modal = document.getElementById('pdfPreviewModal');
  if (modal) modal.classList.add('hidden');
}