/**
 * MODUL PENJADWALAN - UPA BAHASA POLNES (FULL VERSION)
 * - Alur Upload: 1. Upload Excel (multi-sheet & multi-tabel) -> 2. Auto-deteksi Program Studi (nama file + isi sheet)
 * - Dispatcher Format Otomatis (logic UPW tetap utuh, ditambah logic Multi-Tabel untuk TRKBG dkk.):
 *   * 1 sheet = 1 tabel (UPW)   -> nama kelas langsung dari nama sheet (contoh: 1A UPW, 1B UPW)
 *   * 1 sheet = 2+ tabel (TRKBG)-> dipecah otomatis per tabel menjadi kelas terpisah (contoh: 2A TRKBG, 2B TRKBG)
 * - Pilihan Semester berada di Panel Detail Kelas dan otomatis mengikuti jenjang Prodi (D4: 1-8, D3: 1-6)
 * - Hapus per kelas di dalam Panel Detail (tidak menghapus kelas lain dalam antrean)
 * - Validasi upload ulang cerdas per kelas (cek antrean, nama kelas di jadwal_log, & >=80% NIM di peserta_ujian/antrean)
 * - Validasi ketat ANTI-DUPLIKAT NAMA KELAS di jadwal_log (lintas tanggal, hari, sesi, lab, & mahasiswa)
 * - Validasi Kapasitas Lab (Maks 30), Validasi Lab & Sesi Terpakai, Pasangan Lab A/B
 * - Ubah Nama Kelas saat akan dikunci (contoh: 1A UPW -> 2A UPW)
 * - PDF Berita Acara 1 Halaman dengan kop surat lengkap & logo proporsional (tidak gepeng)
 */

let uploadedMahasiswaList = [];
let selectedKelasFilter = '';
let activeDetailKelas = '';

// Ambang irisan NIM untuk mendeteksi kelas yang sudah dijadwalkan / sudah di antrean
// (80% agar 1-2 mahasiswa mengulang lintas kelas seperti di TRKBG tidak memblokir seluruh kelas)
const AMBANG_NIM_SUDAH_TERJADWAL = 0.8;

const ROMAN_KE_ANGKA = {
  I: '1',
  II: '2',
  III: '3',
  IV: '4',
  V: '5',
  VI: '6',
  VII: '7',
  VIII: '8',
  IX: '9',
  X: '10'
};

// Kamus singkatan prodi Polnes (keyword lebih spesifik diletakkan di atas agar tidak salah cocok)
const KAMUS_PRODI_SINGKATAN = [
  { kode: 'UPW', keyword: ['UPW', 'USAHA PERJALANAN WISATA'], match: 'Usaha Perjalanan Wisata', jenjang: 'D4' },
  { kode: 'PAR', keyword: ['PAR', 'PARIWISATA'], match: 'Pariwisata', jenjang: 'D3' },
  { kode: 'HTL', keyword: ['HTL', 'PERHOTELAN'], match: 'Pengelolaan Perhotelan', jenjang: 'D4' },
  { kode: 'PDOK', keyword: ['PDOK', 'PETRO DAN OLEO KIMIA', 'PETRO'], match: 'Petro dan Oleo Kimia', jenjang: 'D3' },
  { kode: 'TKI', keyword: ['TKI', 'TEKNOLOGI KIMIA INDUSTRI', 'KIMIA INDUSTRI'], match: 'Teknologi Kimia Industri', jenjang: 'D4' },
  { kode: 'TIM', keyword: ['TIM', 'TEKNIK INFORMATIKA MULTIMEDIA', 'MULTIMEDIA'], match: 'Teknik Informatika Multimedia', jenjang: 'D4' },
  { kode: 'TRKBG', keyword: ['TRKBG', 'TEKNOLOGI REKAYASA KONSTRUKSI BANGUNAN GEDUNG', 'KONSTRUKSI BANGUNAN GEDUNG', 'KONSTRUKSI BAGUNAN GEDUNG'], match: 'Teknologi Rekayasa Konstruksi Bangunan Gedung', jenjang: 'D4' },
  { kode: 'TRK', keyword: ['TRK', 'TEKNOLOGI REKAYASA KOMPUTER', 'REKAYASA KOMPUTER'], match: 'Teknologi Rekayasa Komputer', jenjang: 'D4' },
  { kode: 'TI', keyword: ['TI', 'TEKNIK INFORMATIKA'], match: 'Teknik Informatika', jenjang: 'D3' },
  { kode: 'TK', keyword: ['TK', 'TEKNIK KOMPUTER'], match: 'Teknik Komputer', jenjang: 'D3' },
  { kode: 'AKM', keyword: ['AKM', 'AKUNTANSI MANAJERIAL'], match: 'Akuntansi Manajerial', jenjang: 'D4' },
  { kode: 'AK', keyword: ['AK', 'AKUNTANSI'], match: 'Akuntansi', jenjang: 'D3' },
  { kode: 'KP', keyword: ['KP', 'KEUANGAN PERBANKAN'], match: 'Keuangan Perbankan', jenjang: 'D4' },
  { kode: 'BD', keyword: ['BD', 'BISNIS DIGITAL'], match: 'Bisnis Digital', jenjang: 'D4' },
  { kode: 'MP', keyword: ['MP', 'MANAJEMEN PEMASARAN', 'PEMASARAN'], match: 'Manajemen Pemasaran', jenjang: 'D4' },
  { kode: 'AB', keyword: ['AB', 'ADMINISTRASI BISNIS'], match: 'Administrasi Bisnis', jenjang: 'D3' },
  { kode: 'RJJ', keyword: ['RJJ', 'REKAYASA JALAN DAN JEMBATAN', 'JEMBATAN'], match: 'Rekayasa Jalan dan Jembatan', jenjang: 'D4' },
  { kode: 'RKBA', keyword: ['RKBA', 'REKAYASA KONSTRUKSI BANGUNAN AIR', 'BANGUNAN AIR'], match: 'Rekayasa Konstruksi Bangunan Air', jenjang: 'D4' },
  { kode: 'TS', keyword: ['TS', 'TEKNIK SIPIL'], match: 'Teknik Sipil', jenjang: 'D3' },
  { kode: 'TRPE', keyword: ['TRPE', 'PEMBANGKIT ENERGI'], match: 'Teknologi Rekayasa Pembangkit Energi', jenjang: 'D4' },
  { kode: 'TL', keyword: ['TL', 'TEKNIK LISTRIK'], match: 'Teknik Listrik', jenjang: 'D3' },
  { kode: 'TAB', keyword: ['TAB', 'TEKNIK ALAT BERAT', 'ALAT BERAT'], match: 'Teknik Alat Berat', jenjang: 'D3' },
  { kode: 'TMPP', keyword: ['TMPP', 'TEKNIK MESIN PRODUKSI DAN PERAWATAN', 'MESIN PRODUKSI'], match: 'Teknik Mesin Produksi dan Perawatan', jenjang: 'D4' },
  { kode: 'PPM', keyword: ['PPM', 'PERAWATAN DAN PERBAIKAN MESIN'], match: 'Perawatan dan Perbaikan Mesin', jenjang: 'D3' },
  { kode: 'ARS', keyword: ['ARS', 'ARSITEKTUR BANGUNAN GEDUNG', 'ARSITEKTUR'], match: 'Arsitektur Bangunan Gedung', jenjang: 'D4' },
  { kode: 'DPKS', keyword: ['DPKS', 'DESAIN PRODUK KAYU DAN SERAT'], match: 'Desain Produk Kayu dan Serat', jenjang: 'D4' },
  { kode: 'NK', keyword: ['NK', 'NAUTIKA'], match: 'Nautika', jenjang: 'D3' },
  { kode: 'TEK', keyword: ['TEK', 'TEKNIKA'], match: 'Teknika', jenjang: 'D3' },
  { kode: 'KALK', keyword: ['KALK', 'KETATALAKSANAAN PELAYARAN'], match: 'Ketatalaksanaan Pelayaran', jenjang: 'D3' }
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

  const fileInput = document.getElementById('excelFileInput');
  if (fileInput) {
    fileInput.addEventListener('change', handleExcelUpload);
  }

  const selectSemester = document.getElementById('selectSemester');
  if (selectSemester) {
    selectSemester.addEventListener('change', () => {
      renderTabelAntrean();
    });
  }
});

function bersihkanTombolSemuaKelasStatik() {
  const buttons = document.querySelectorAll('button, span, div');
  buttons.forEach(el => {
    if (el.innerText && el.innerText.includes('Semua Kelas')) {
      el.remove();
    }
  });
}

function normalisasiNamaKelasRapi(nama) {
  return String(nama || '').trim().toUpperCase().replace(/\s+/g, ' ');
}

function normalisasiNamaKelasPadat(nama) {
  return String(nama || '').trim().toUpperCase().replace(/\s+/g, '');
}

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function chunkArray(arr, size = 100) {
  const result = [];
  for (let i = 0; i < arr.length; i += size) {
    result.push(arr.slice(i, i + size));
  }
  return result;
}

function isJadwalReguler(row) {
  const jt = String(row?.jenis_tes || '').toUpperCase();
  const st = String(row?.status || '').toUpperCase();
  return !jt.includes('REMEDIAL') && !st.includes('REMEDIAL');
}

/**
 * Ambil kode singkatan prodi (mis. TRKBG, UPW, RJJ) dari nilai dropdown #selectProdi
 */
function ambilKodeProdiDariDropdown(prodiValue) {
  const valUpper = String(prodiValue || '').toUpperCase();
  const found = KAMUS_PRODI_SINGKATAN.find(item =>
    valUpper.includes(item.match.toUpperCase())
  );
  return found ? found.kode : '';
}

/**
 * Dropdown Semester (di Panel Detail bawah) otomatis mengikuti jenjang Prodi:
 * - Belum ada Prodi -> "-- Pilih Prodi Dulu --"
 * - D4 -> Semester 1 s/d 8
 * - D3 -> Semester 1 s/d 6
 */
function initDynamicSemesterByProdi() {
  const selectProdi = document.getElementById('selectProdi');
  if (!selectProdi) return;

  selectProdi.addEventListener('change', () => {
    updateOpsiSemesterDariProdi(selectProdi.value);
    renderTabelAntrean();
  });

  updateOpsiSemesterDariProdi(selectProdi.value);
}

function updateOpsiSemesterDariProdi(prodiValue) {
  const selectSemester = document.getElementById('selectSemester');
  if (!selectSemester) return;

  const valUpper = String(prodiValue || '').trim().toUpperCase();
  if (!valUpper) {
    selectSemester.innerHTML = `<option value="">-- Pilih Prodi Dulu --</option>`;
    return;
  }

  const isD4 = valUpper.includes('D4') || valUpper.includes('SARJANA TERAPAN');
  const maxSemester = isD4 ? 8 : 6;
  const previousVal = parseInt(selectSemester.value, 10);

  let html = `<option value="">Pilih Sem (1-${maxSemester})</option>`;
  for (let s = 1; s <= maxSemester; s++) {
    const selected = (!Number.isNaN(previousVal) && previousVal === s) ? 'selected' : '';
    html += `<option value="${s}" ${selected}>Semester ${s}</option>`;
  }
  selectSemester.innerHTML = html;
}

/**
 * Ambil cuplikan teks baris atas sheet pertama untuk membantu auto-deteksi Prodi
 * (mis. jika nama file sudah diganti tidak mencantumkan kode prodi)
 */
function ekstrakTeksHeaderSampel(workbook) {
  const sheetNames = workbook.SheetNames || [];
  if (sheetNames.length === 0) return '';

  const ws = workbook.Sheets[sheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  return rows
    .slice(0, 15)
    .map(r => (r || []).map(c => String(c ?? '').trim()).filter(Boolean).join(' '))
    .filter(Boolean)
    .join(' ');
}

/**
 * Auto-deteksi Program Studi pada dropdown berdasarkan nama file, nama sheet, & isi kop sheet
 */
function autoDetectProdiFromText(fileName, sheetNames = [], sampleHeaderText = '') {
  const selectProdi = document.getElementById('selectProdi');
  if (!selectProdi) return '';

  const combinedText = `${fileName} ${sheetNames.join(' ')} ${sampleHeaderText}`.toUpperCase();
  const matchedEntry = KAMUS_PRODI_SINGKATAN.find(item =>
    item.keyword.some(k => {
      const pattern = `(?:^|[^A-Z0-9])${escapeRegex(k.toUpperCase())}(?:$|[^A-Z0-9])`;
      return new RegExp(pattern, 'i').test(combinedText);
    })
  );

  if (!matchedEntry) return '';

  const options = Array.from(selectProdi.options);
  const targetOption = options.find(opt => {
    const t = `${opt.value} ${opt.text}`.toUpperCase();
    return t.includes(matchedEntry.match.toUpperCase());
  });

  if (targetOption) {
    selectProdi.value = targetOption.value;
    updateOpsiSemesterDariProdi(targetOption.value);
    return targetOption.value;
  }
  return '';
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

// =====================================================================
// DETEKSI FORMAT EXCEL & PARSER (UPW SINGLE-TABEL + TRKBG MULTI-TABEL)
// =====================================================================

/**
 * Mencari SEMUA baris header tabel mahasiswa (memiliki kolom NAMA & NIM) di satu sheet
 */
function deteksiSemuaHeaderTabel(rows) {
  const headers = [];

  for (let i = 0; i < rows.length; i++) {
    const rawRow = rows[i] || [];
    const upperCells = rawRow.map(cell => String(cell ?? '').trim().toUpperCase());

    const idxNim = upperCells.findIndex(c =>
      c.length > 0 && c.length <= 40 && (c === 'NIM' || /(?:^|[^A-Z])NIM(?:$|[^A-Z])/.test(c))
    );
    const idxNama = upperCells.findIndex(c =>
      c.length > 0 && c.length <= 40 && (
        c === 'NAMA' ||
        c.includes('NAMA MAHASISWA') ||
        c.includes('NAMA LENGKAP') ||
        c === 'NAMA MHS'
      )
    );

    if (idxNim !== -1 && idxNama !== -1 && idxNim !== idxNama) {
      headers.push({ rowIdx: i, colNama: idxNama, colNim: idxNim });
    }
  }

  return headers;
}

/**
 * Mengekstrak baris mahasiswa valid dari rentang baris [startRow, endRow)
 */
function ekstrakBarisMahasiswa(rows, startRow, endRow, colNama, colNim, namaKelas, prodiDefault) {
  const hasil = [];
  const kelasRapi = normalisasiNamaKelasRapi(namaKelas);

  for (let i = startRow; i < endRow; i++) {
    const row = rows[i];
    if (!row || row.length < 2) continue;

    const nimRaw = String(row[colNim] ?? '').trim();
    const namaRaw = String(row[colNama] ?? '').trim();

    if (!nimRaw || !namaRaw) continue;
    if (nimRaw.toLowerCase() === 'nim' || namaRaw.toLowerCase().includes('nama mahasiswa')) continue;

    // Pastikan NIM berupa angka (minimal 6 digit agar baris catatan/kosong tidak ikut terbaca)
    const nimClean = nimRaw.replace(/\.0$/, '');
    if (!/^\d{6,}$/.test(nimClean)) continue;

    hasil.push({
      nim: nimClean,
      nama: namaRaw.toUpperCase(),
      nama_kelas: kelasRapi,
      program_studi: prodiDefault
    });
  }

  return hasil;
}

/**
 * LOGIC 1 (UPW / FORMAT SIMPLE - TETAP UTUH):
 * 1 sheet berisi 1 tabel mahasiswa -> nama kelas langsung mengikuti nama sheet
 */
function parseMahasiswaDariWorksheet(worksheet, namaKelasSheet, prodiDefault, headerInfo = null) {
  const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });
  let headerRowIdx = 0;
  let colNama = 1;
  let colNim = 2;

  if (headerInfo) {
    headerRowIdx = headerInfo.rowIdx;
    colNama = headerInfo.colNama;
    colNim = headerInfo.colNim;
  } else {
    const headers = deteksiSemuaHeaderTabel(rows);
    if (headers.length > 0) {
      headerRowIdx = headers[0].rowIdx;
      colNama = headers[0].colNama;
      colNim = headers[0].colNim;
    }
  }

  return ekstrakBarisMahasiswa(
    rows,
    headerRowIdx + 1,
    rows.length,
    colNama,
    colNim,
    namaKelasSheet,
    prodiDefault
  );
}

/**
 * Menentukan nama kelas masing-masing tabel dalam 1 sheet multi-tabel (contoh: sheet "2AB" -> "2A TRKBG", "2B TRKBG")
 * - Angka semester diprioritaskan dari nama sheet agar aman dari typo copy-paste judul (mis. sheet 6AB tertulis IV A/IVB)
 * - Huruf kelas (A/B/C/dst.) diambil dari judul tabel masing-masing (mis. "I B" di atas -> B, "I A" di bawah -> A)
 */
function buatNamaKelasMultiTabel(sheetName, titleLines, tableIndex, kodeProdi) {
  const sn = String(sheetName || '').trim().toUpperCase();

  // Ambil angka semester & huruf kelas dari nama sheet (contoh: "2AB" -> sem="2", letters="AB")
  const mSheet = sn.match(/^(\d+)\s*([A-Z]+)/);
  const semFromSheet = mSheet ? mSheet[1] : (sn.match(/^(\d+)/)?.[1] || '');
  const sheetLetters = mSheet ? mSheet[2] : '';

  let semFromTitle = '';
  let hurufKelas = '';

  // Pindai judul dari baris terdekat di atas header tabel
  for (let i = titleLines.length - 1; i >= 0; i--) {
    const up = titleLines[i].toUpperCase().replace(/\s+/g, ' ').trim();
    if (!up.includes('DAFTAR HADIR') && !up.includes('KELAS')) continue;

    // Tangkap pola seperti: "I B", "IV A", "IVB", "VIII B", "2 A", "2B"
    const m = up.match(/(?:^|\s)(X|IX|VIII|VII|VI|IV|V|III|II|I|\d+)\s*([A-Z])(?:\s|$)/);
    if (m) {
      const tok = m[1];
      semFromTitle = ROMAN_KE_ANGKA[tok] || tok;
      hurufKelas = m[2];
      break;
    }

    // Fallback pola "KELAS : B" atau "KELAS B"
    const m2 = up.match(/KELAS\s*[:\-]?\s*([A-Z])(?:\s|$)/);
    if (m2) {
      hurufKelas = m2[1];
      break;
    }
  }

  const semFinal = semFromSheet || semFromTitle || '';
  if (!hurufKelas) {
    hurufKelas = sheetLetters.length > tableIndex
      ? sheetLetters[tableIndex]
      : String.fromCharCode(65 + tableIndex);
  }

  const dasarNama = `${semFinal}${hurufKelas}`.trim();
  return normalisasiNamaKelasRapi(kodeProdi ? `${dasarNama} ${kodeProdi}` : dasarNama);
}

/**
 * LOGIC 2 (TRKBG / MULTI-TABEL DALAM 1 SHEET):
 * Memecah 1 sheet berisi 2+ tabel vertikal menjadi array objek kelas terpisah
 */
function parseMultiTabelDariWorksheet(rows, sheetName, headerRows, prodiDefault, kodeProdi) {
  const hasilKelas = [];
  const usedNames = new Set();

  for (let idx = 0; idx < headerRows.length; idx++) {
    const header = headerRows[idx];
    const prevEnd = idx > 0 ? headerRows[idx - 1].rowIdx + 1 : 0;
    const startScan = Math.max(prevEnd, header.rowIdx - 12);
    const nextHeaderRow = idx + 1 < headerRows.length ? headerRows[idx + 1].rowIdx : rows.length;

    const titleLines = rows
      .slice(startScan, header.rowIdx)
      .map(r => (r || []).map(c => String(c ?? '').trim()).filter(Boolean).join(' '))
      .filter(Boolean);

    let namaKelasFinal = buatNamaKelasMultiTabel(sheetName, titleLines, idx, kodeProdi);

    // Pengaman jika ada dua tabel di sheet yang sama kebetulan menghasilkan label identik
    if (usedNames.has(namaKelasFinal)) {
      let suffix = 2;
      while (usedNames.has(`${namaKelasFinal} (${suffix})`)) suffix++;
      namaKelasFinal = `${namaKelasFinal} (${suffix})`;
    }
    usedNames.add(namaKelasFinal);

    const mahasiswa = ekstrakBarisMahasiswa(
      rows,
      header.rowIdx + 1,
      nextHeaderRow,
      header.colNama,
      header.colNim,
      namaKelasFinal,
      prodiDefault
    );

    if (mahasiswa.length > 0) {
      hasilKelas.push({
        namaKelas: namaKelasFinal,
        mahasiswa,
        mode: 'MULTI_TABEL'
      });
    }
  }

  // Urutkan rapi (contoh: 2A TRKBG tampil lebih dulu daripada 2B TRKBG)
  hasilKelas.sort((a, b) => a.namaKelas.localeCompare(b.namaKelas, 'id', { numeric: true }));
  return hasilKelas;
}

/**
 * DISPATCHER UTAMA:
 * Memilih otomatis antara Logic UPW (1 tabel per sheet) vs Logic Multi-Tabel (TRKBG dkk.)
 */
function bacaKelasDariWorksheet(worksheet, sheetName, prodiDefault, kodeProdi) {
  const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });
  const headerRows = deteksiSemuaHeaderTabel(rows);

  // Lebih dari 1 header tabel NAMA + NIM dalam 1 sheet -> gunakan Logic Multi-Tabel (TRKBG)
  if (headerRows.length > 1) {
    return parseMultiTabelDariWorksheet(rows, sheetName, headerRows, prodiDefault, kodeProdi);
  }

  // 0 atau 1 header tabel -> tetap gunakan Logic UPW (1 sheet = 1 kelas) tanpa perubahan
  const namaKelasSheet = normalisasiNamaKelasRapi(sheetName);
  const parsedMhs = parseMahasiswaDariWorksheet(
    worksheet,
    namaKelasSheet,
    prodiDefault,
    headerRows[0] || null
  );

  if (parsedMhs.length === 0) return [];
  return [{
    namaKelas: namaKelasSheet,
    mahasiswa: parsedMhs,
    mode: 'SINGLE_TABEL'
  }];
}

/**
 * Helper validasi upload per kelas:
 * 1. Belum ada di antrean_mahasiswa (berdasarkan nama kelas)
 * 2. Belum ada di jadwal_log non-remedial (berdasarkan nama kelas)
 * 3. Mayoritas NIM (>= 80%) belum terdaftar di peserta_ujian non-remedial
 *    -> Menangkap kasus kelas yang di-rename saat dikunci (contoh: 1A UPW -> 2A UPW)
 * 4. Mayoritas NIM (>= 80%) belum berada di antrean_mahasiswa
 *    -> Jika hanya 1-2 NIM beririsan (mis. mengulang di kelas lain), tetap diizinkan dengan catatan peringatan
 */
async function validasiKelayakanUploadKelas(namaKelasUpper, daftarNim, jadwalReguler, jadwalRegulerMap) {
  const peringatan = [];

  // 1. Cek nama kelas di antrean
  const { data: antreanKelas, error: errAntrean } = await window.supabaseClient
    .from('antrean_mahasiswa')
    .select('id, nama_kelas, nim')
    .ilike('nama_kelas', namaKelasUpper);

  if (errAntrean) throw errAntrean;
  if (antreanKelas && antreanKelas.length > 0) {
    return {
      boleh: false,
      pesan: `Sudah ada di antrean (${antreanKelas.length} mahasiswa).`
    };
  }

  // 2. Cek nama kelas di jadwal_log (reguler)
  const targetPadat = normalisasiNamaKelasPadat(namaKelasUpper);
  const bentrokNamaKelas = jadwalReguler.find(j => {
    const parts = String(j.nama_kelas || '')
      .split(',')
      .map(s => normalisasiNamaKelasPadat(s))
      .filter(Boolean);
    return parts.includes(targetPadat);
  });

  if (bentrokNamaKelas) {
    return {
      boleh: false,
      pesan: `Sudah dijadwalkan sebagai "${bentrokNamaKelas.nama_kelas}" (${bentrokNamaKelas.tanggal}, ${bentrokNamaKelas.ruang_lab}).`
    };
  }

  // 3. Cek NIM di peserta_ujian (reguler) -> mendeteksi kelas yang di-rename saat dikunci
  const uniqueNimList = [...new Set(daftarNim)];
  if (uniqueNimList.length > 0 && jadwalRegulerMap.size > 0) {
    const nimTerjadwalSet = new Set();
    const frekuensiJadwal = new Map();

    for (const chunk of chunkArray(uniqueNimList, 100)) {
      const { data: pesertaCek, error: errPeserta } = await window.supabaseClient
        .from('peserta_ujian')
        .select('nim, jadwal_id')
        .in('nim', chunk);

      if (errPeserta) throw errPeserta;

      (pesertaCek || []).forEach(p => {
        if (!jadwalRegulerMap.has(p.jadwal_id)) return;
        nimTerjadwalSet.add(String(p.nim).trim());
        frekuensiJadwal.set(p.jadwal_id, (frekuensiJadwal.get(p.jadwal_id) || 0) + 1);
      });
    }

    const rasioTerjadwal = nimTerjadwalSet.size / uniqueNimList.length;
    if (rasioTerjadwal >= AMBANG_NIM_SUDAH_TERJADWAL) {
      let topJadwalId = null;
      let maxCount = 0;
      frekuensiJadwal.forEach((cnt, jId) => {
        if (cnt > maxCount) {
          maxCount = cnt;
          topJadwalId = jId;
        }
      });
      const jadwalRef = jadwalRegulerMap.get(topJadwalId);
      const labelKelasRef = jadwalRef ? `"${jadwalRef.nama_kelas}" (${jadwalRef.tanggal})` : 'jadwal sebelumnya';

      return {
        boleh: false,
        pesan: `${nimTerjadwalSet.size}/${uniqueNimList.length} mahasiswa sudah dijadwalkan sebagai ${labelKelasRef}.`
      };
    }
  }

  // 4. Cek NIM yang masih berada di antrean_mahasiswa
  if (uniqueNimList.length > 0) {
    const nimAntreSet = new Set();
    const irisanInfo = [];

    for (const chunk of chunkArray(uniqueNimList, 100)) {
      const { data: antreanNim, error: errAntreanNim } = await window.supabaseClient
        .from('antrean_mahasiswa')
        .select('nim, nama_kelas')
        .in('nim', chunk);

      if (errAntreanNim) throw errAntreanNim;
      (antreanNim || []).forEach(a => {
        const nimStr = String(a.nim).trim();
        if (!nimAntreSet.has(nimStr)) {
          nimAntreSet.add(nimStr);
          irisanInfo.push(`${nimStr} (${a.nama_kelas})`);
        }
      });
    }

    const rasioAntre = nimAntreSet.size / uniqueNimList.length;
    if (rasioAntre >= AMBANG_NIM_SUDAH_TERJADWAL) {
      return {
        boleh: false,
        pesan: `${nimAntreSet.size}/${uniqueNimList.length} mahasiswa masih berada di antrean (contoh: ${irisanInfo[0]}).`
      };
    } else if (nimAntreSet.size > 0) {
      peringatan.push(`• ${namaKelasUpper}: ada ${nimAntreSet.size} NIM yang juga tercatat di kelas lain (${irisanInfo.join(', ')}).`);
    }
  }

  return { boleh: true, peringatan };
}

/**
 * Handle Upload Excel (Otomatis deteksi UPW single-tabel maupun TRKBG multi-tabel):
 * 1. Upload file -> auto-deteksi Prodi dari nama file, nama sheet, & isi kop sheet
 * 2. Tiap sheet melewati dispatcher (1 tabel -> Logic UPW, 2+ tabel -> Logic Multi-Tabel)
 * 3. Tiap kelas hasil pembacaan divalidasi terpisah terhadap antrean, jadwal_log, & peserta_ujian
 */
async function handleExcelUpload(e) {
  const file = e.target.files[0];
  if (!file) return;

  const fileNameText = document.getElementById('fileNameText');
  if (fileNameText) {
    fileNameText.innerText = file.name;
    fileNameText.classList.add('text-polnes-main', 'font-bold');
  }

  const resetInputFile = () => {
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
      const sheetNames = workbook.SheetNames || [];

      if (sheetNames.length === 0) {
        alert('File Excel tidak memiliki sheet yang valid.');
        resetInputFile();
        return;
      }

      // 1. Auto-deteksi Program Studi dari nama file, nama sheet, & cuplikan kop sheet pertama
      const selectProdi = document.getElementById('selectProdi');
      const sampleHeaderText = ekstrakTeksHeaderSampel(workbook);
      const prodiTerdeteksi = autoDetectProdiFromText(file.name, sheetNames, sampleHeaderText);
      const prodiFinal = prodiTerdeteksi || (selectProdi ? selectProdi.value : '');

      if (!prodiFinal) {
        alert('Program Studi tidak dapat dideteksi otomatis dari file ini. Silakan pilih Program Studi secara manual di kolom 2, lalu pilih ulang file Excel.');
        resetInputFile();
        return;
      }

      const kodeProdi = ambilKodeProdiDariDropdown(prodiFinal);
      updateOpsiSemesterDariProdi(prodiFinal);

      // Ambil daftar jadwal reguler sekali untuk cek nama kelas & NIM peserta_ujian
      const { data: semuaJadwalLog, error: errJadwal } = await window.supabaseClient
        .from('jadwal_log')
        .select('id, nama_kelas, jenis_tes, tanggal, sesi, ruang_lab, status')
        .order('id', { ascending: false });

      if (errJadwal) throw errJadwal;

      const jadwalReguler = (semuaJadwalLog || []).filter(isJadwalReguler);
      const jadwalRegulerMap = new Map(jadwalReguler.map(j => [j.id, j]));

      // 2. Baca seluruh sheet melalui dispatcher (UPW single-tabel / TRKBG multi-tabel)
      let totalMasuk = 0;
      const kelasBerhasil = [];
      const kelasDilewati = [];
      const catatanIrisan = [];
      const modeTerpakai = new Set();

      for (const sheetName of sheetNames) {
        const worksheet = workbook.Sheets[sheetName];
        const daftarKelasSheet = bacaKelasDariWorksheet(worksheet, sheetName, prodiFinal, kodeProdi);

        for (const itemKelas of daftarKelasSheet) {
          modeTerpakai.add(itemKelas.mode);
          const { namaKelas, mahasiswa } = itemKelas;
          if (!mahasiswa || mahasiswa.length === 0) continue;

          const daftarNim = mahasiswa.map(m => m.nim);
          const validasi = await validasiKelayakanUploadKelas(
            namaKelas,
            daftarNim,
            jadwalReguler,
            jadwalRegulerMap
          );

          if (!validasi.boleh) {
            kelasDilewati.push(`• ${namaKelas}: ${validasi.pesan}`);
            continue;
          }

          if (validasi.peringatan && validasi.peringatan.length > 0) {
            catatanIrisan.push(...validasi.peringatan);
          }

          const payload = mahasiswa.map(m => ({
            nim: m.nim,
            nama: m.nama,
            nama_kelas: m.nama_kelas,
            program_studi: m.program_studi
          }));

          const { error } = await window.supabaseClient
            .from('antrean_mahasiswa')
            .insert(payload);

          if (error) {
            kelasDilewati.push(`• ${namaKelas}: Gagal simpan (${error.message})`);
            continue;
          }

          totalMasuk += payload.length;
          kelasBerhasil.push(`${namaKelas} (${payload.length})`);
        }
      }

      if (totalMasuk === 0) {
        let pesanTolak = `[DITOLAK] Tidak ada kelas baru yang diunggah dari file "${file.name}".`;
        if (kelasDilewati.length > 0) {
          pesanTolak += `\n\nSeluruh kelas pada file ini sudah berada di antrean atau sudah dijadwalkan:\n${kelasDilewati.join('\n')}`;
        } else {
          pesanTolak += `\n\nTidak ditemukan baris data mahasiswa yang valid pada file ini.`;
        }
        alert(pesanTolak);
        resetInputFile();
        return;
      }

      const labelMode = [];
      if (modeTerpakai.has('SINGLE_TABEL')) labelMode.push('Single-Tabel (1 sheet 1 kelas)');
      if (modeTerpakai.has('MULTI_TABEL')) labelMode.push('Multi-Tabel (1 sheet 2+ kelas)');

      let ringkasan = `Upload selesai!\nProgram Studi: ${prodiFinal}\nFormat Terdeteksi: ${labelMode.join(' & ')}\nTotal Mahasiswa Masuk Antrean: ${totalMasuk}`;
      if (kelasBerhasil.length > 0) {
        ringkasan += `\n\nKelas Berhasil (${kelasBerhasil.length}):\n${kelasBerhasil.join(', ')}`;
      }
      if (kelasDilewati.length > 0) {
        ringkasan += `\n\nKelas Dilewati (${kelasDilewati.length}):\n${kelasDilewati.join('\n')}`;
      }
      if (catatanIrisan.length > 0) {
        ringkasan += `\n\nCatatan Irisan NIM (tetap diunggah):\n${catatanIrisan.join('\n')}`;
      }

      alert(ringkasan);
      resetInputFile();
      await loadAntreanDariSupabase();

    } catch (err) {
      alert('Gagal membaca atau mengunggah file Excel: ' + err.message);
      resetInputFile();
    }
  };
  reader.readAsArrayBuffer(file);
}

/**
 * Memuat daftar antrean dari Supabase
 */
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
    if (activeDetailKelas && !kelasSet.includes(activeDetailKelas)) {
      tutupDetailKelas(true);
    }

    const statusText = document.getElementById('antreanStatusText');
    if (statusText) {
      statusText.innerText = kelasSet.length > 0
        ? `Terdapat ${kelasSet.length} kelas (${uploadedMahasiswaList.length} mahasiswa) dalam antrean. Klik tombol Detail untuk menjadwalkan atau menghapus kelas tertentu.`
        : `Belum ada data mahasiswa dalam antrean. Silakan upload file Excel di atas.`;
    }

    renderListAntreanKelas();
    renderTabelAntrean();
    bersihkanTombolSemuaKelasStatik();
  } catch (err) {
    console.error('Gagal memuat antrean:', err);
  }
}

/**
 * Render daftar antrean dalam bentuk LIST ringkas per kelas + tombol "Detail"
 */
function renderListAntreanKelas() {
  const container = document.getElementById('filterKelasContainer');
  if (!container) return;

  const kelasSet = [...new Set(uploadedMahasiswaList.map(m => m.nama_kelas))];
  if (kelasSet.length === 0) {
    container.innerHTML = `<div class="text-xs text-slate-400 italic">Belum ada kelas dalam antrean.</div>`;
    return;
  }

  container.innerHTML = `
    <div class="w-full space-y-2">
      ${kelasSet.map(k => {
        const listKelas = uploadedMahasiswaList.filter(m => m.nama_kelas === k);
        const prodiKelas = listKelas[0]?.program_studi || '-';
        const isActive = activeDetailKelas === k;
        const kSafe = String(k).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        return `
          <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl border transition-all ${
            isActive ? 'bg-emerald-50 border-polnes-main' : 'bg-white border-slate-200 hover:bg-slate-50'
          }">
            <div>
              <span class="text-xs font-extrabold text-slate-800">${k}</span>
              <span class="ml-2 text-[11px] font-semibold text-slate-500">${listKelas.length} mahasiswa &bull; ${prodiKelas}</span>
            </div>
            <div class="flex items-center gap-2">
              <button
                type="button"
                onclick="bukaDetailKelas('${kSafe}')"
                class="px-3 py-1.5 rounded-lg bg-polnes-main hover:bg-polnes-dark text-white text-xs font-bold transition-all"
              >
                Detail
              </button>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

/**
 * Saat tombol "Detail" di list kelas diklik:
 * - Membuka #detailKelasPanel dan mengisi judul + label tombol hapus kelas
 * - Mengisi input "Nama Kelas Jadwal" (bisa diubah misal 1A UPW -> 2A UPW)
 * - Mengisi dropdown Semester sesuai jenjang Prodi (#selectProdi di atas atau prodi milik kelas)
 */
function bukaDetailKelas(namaKelas) {
  selectedKelasFilter = namaKelas;
  activeDetailKelas = namaKelas;

  const panel = document.getElementById('detailKelasPanel');
  const judul = document.getElementById('detailKelasJudul');
  const labelHapus = document.getElementById('labelHapusKelasBtn');
  if (panel) panel.classList.remove('hidden');
  if (judul) judul.textContent = namaKelas;
  if (labelHapus) labelHapus.textContent = `Hapus ${namaKelas}`;

  const inputKelasJadwal = document.getElementById('inputKelasJadwal');
  if (inputKelasJadwal) {
    inputKelasJadwal.value = namaKelas;
  }

  // Opsi semester mengikuti prodi milik kelas; jika kosong pakai #selectProdi di atas
  const selectProdi = document.getElementById('selectProdi');
  const listKelas = uploadedMahasiswaList.filter(m => m.nama_kelas === namaKelas);
  const prodiKelas = listKelas[0]?.program_studi || '';
  const prodiAktif = prodiKelas || (selectProdi ? selectProdi.value : '');
  updateOpsiSemesterDariProdi(prodiAktif);

  renderListAntreanKelas();
  renderTabelAntrean();

  if (panel) {
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function tutupDetailKelas(skipRender = false) {
  activeDetailKelas = '';
  const panel = document.getElementById('detailKelasPanel');
  if (panel) panel.classList.add('hidden');
  const labelHapus = document.getElementById('labelHapusKelasBtn');
  if (labelHapus) labelHapus.textContent = 'Hapus Kelas Ini';
  if (!skipRender) renderListAntreanKelas();
}

function filterKelas(namaKelas) {
  bukaDetailKelas(namaKelas);
}

function renderTabelAntrean() {
  const tbody = document.getElementById('tabelAntreanMhsBody');
  if (!tbody) return;

  const kelasTarget = activeDetailKelas || selectedKelasFilter;
  const filteredList = uploadedMahasiswaList.filter(m => m.nama_kelas === kelasTarget);

  if (filteredList.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="px-4 py-8 text-center text-slate-400 text-xs italic">Klik tombol Detail pada salah satu kelas di atas untuk melihat daftar mahasiswa.</td></tr>`;
    return;
  }

  const semesterDipilih = document.getElementById('selectSemester')?.value || '';

  tbody.innerHTML = filteredList.map((mhs, idx) => {
    const autoMeja = `STUDENT${String(idx + 1).padStart(2, '0')}`;
    return `
      <tr class="hover:bg-slate-50 transition-colors">
        <td class="px-4 py-3 text-center">
          <input type="checkbox" value="${mhs.id}" class="mhs-checkbox rounded text-polnes-main cursor-pointer" checked>
        </td>
        <td class="px-4 py-3 text-xs font-semibold">${idx + 1}</td>
        <td class="px-4 py-3 text-xs font-bold text-slate-800">${mhs.nim}</td>
        <td class="px-4 py-3 text-xs font-medium">${mhs.nama}</td>
        <td class="px-4 py-3 text-xs font-semibold text-slate-600">${mhs.nama_kelas}</td>
        <td class="px-4 py-3 text-[11px] font-bold text-sky-700 uppercase">${mhs.program_studi || '-'} ${semesterDipilih ? `(Sem ${semesterDipilih})` : ''}</td>
        <td class="px-4 py-3 text-xs font-mono font-bold text-emerald-600">${autoMeja}</td>
      </tr>
    `;
  }).join('');
}

function toggleSelectAllMhs(masterCheckbox) {
  const checkboxes = document.querySelectorAll('.mhs-checkbox');
  checkboxes.forEach(cb => cb.checked = masterCheckbox.checked);
}

/**
 * HAPUS HANYA 1 KELAS YANG SEDANG DIBUKA DI PANEL DETAIL
 * Kelas lain dalam antrean tetap aman dan tidak ikut terhapus
 */
async function hapusKelasAntreanSaatIni() {
  const kelasTarget = activeDetailKelas || selectedKelasFilter;
  const mhsKelas = uploadedMahasiswaList.filter(m => m.nama_kelas === kelasTarget);

  if (!kelasTarget || mhsKelas.length === 0) {
    alert('Pilih kelas yang ingin dihapus dengan menekan tombol Detail terlebih dahulu.');
    return;
  }

  const konfirmasi = confirm(
    `Yakin ingin menghapus kelas "${kelasTarget}" (${mhsKelas.length} mahasiswa) dari antrean?\n\n` +
    `Kelas lain dalam antrean tidak akan ikut terhapus. Jika nanti kelas ini ingin dijadwalkan, Anda bisa meng-upload ulang file Excel-nya.`
  );
  if (!konfirmasi) return;

  try {
    const idsHapus = mhsKelas.map(m => m.id);
    const { error } = await window.supabaseClient
      .from('antrean_mahasiswa')
      .delete()
      .in('id', idsHapus);

    if (error) throw error;

    tutupDetailKelas(true);
    alert(`Kelas "${kelasTarget}" (${idsHapus.length} mahasiswa) berhasil dihapus dari antrean.`);
    await loadAntreanDariSupabase();
  } catch (err) {
    alert(`Gagal menghapus kelas "${kelasTarget}": ` + err.message);
  }
}

/**
 * KUNCI SESI UJIAN:
 * - Validasi ketat ANTI-DUPLIKAT NAMA KELAS di jadwal_log (lintas tanggal, hari, sesi, lab, & mahasiswa)
 * - Validasi kapasitas maks 30, lab bentrok di tanggal+sesi, & pasangan lab A/B
 */
async function kunciSesiUjianKeSupabase() {
  const checkboxes = document.querySelectorAll('.mhs-checkbox:checked');
  if (checkboxes.length === 0) {
    alert('Pilih minimal 1 mahasiswa yang akan dimasukkan ke sesi ujian!');
    return;
  }

  const jenisTes = document.getElementById('selectJenisTes').value;
  const tanggal = document.getElementById('inputTanggalUjian').value;
  const sesi = document.getElementById('selectSesi').value;
  const ruangLabDipilih = document.getElementById('selectLab').value;
  const inputKelasJadwal = document.getElementById('inputKelasJadwal');
  const selectSemester = document.getElementById('selectSemester');
  const namaKelasOverride = inputKelasJadwal ? normalisasiNamaKelasRapi(inputKelasJadwal.value) : '';
  const semesterDipilih = selectSemester ? selectSemester.value : '';

  if (selectSemester && selectSemester.options.length > 1 && !semesterDipilih) {
    alert('Harap pilih Semester terlebih dahulu!');
    selectSemester.focus();
    return;
  }

  if (!tanggal) {
    alert('Harap tentukan tanggal ujian terlebih dahulu!');
    return;
  }

  const selectedIds = Array.from(checkboxes).map(cb => parseInt(cb.value, 10));
  const mahasiswaTerpilih = uploadedMahasiswaList.filter(m => selectedIds.includes(m.id));
  const jumlahDipilih = mahasiswaTerpilih.length;

  if (jumlahDipilih > 30) {
    alert(`[DITOLAK] Kapasitas ${ruangLabDipilih} maksimal adalah 30 mahasiswa! Anda memilih ${jumlahDipilih} mahasiswa.`);
    return;
  }

  // Jika admin mengisi nama kelas baru (contoh: 1A UPW -> 2A UPW), gunakan nama tersebut
  const kelasAsli = [...new Set(mahasiswaTerpilih.map(m => normalisasiNamaKelasRapi(m.nama_kelas)))].join(', ');
  const kelasSimpan = namaKelasOverride || kelasAsli;

  if (!kelasSimpan) {
    alert('Nama Kelas Jadwal tidak boleh kosong!');
    return;
  }

  try {
    // 1. VALIDASI KETAT ANTI-DUPLIKAT NAMA KELAS (lintas tanggal, hari, sesi, lab, jenis tes, & mahasiswa)
    const { data: semuaJadwalLog, error: errCekKelas } = await window.supabaseClient
      .from('jadwal_log')
      .select('id, nama_kelas, jenis_tes, tanggal, sesi, ruang_lab, jumlah_mhs, status')
      .order('id', { ascending: false });

    if (errCekKelas) throw errCekKelas;

    const jadwalReguler = (semuaJadwalLog || []).filter(isJadwalReguler);

    const targetPadatList = kelasSimpan
      .split(',')
      .map(s => normalisasiNamaKelasPadat(s))
      .filter(Boolean);

    const bentrokKelas = jadwalReguler.find(j => {
      const existingParts = String(j.nama_kelas || '')
        .split(',')
        .map(s => normalisasiNamaKelasPadat(s))
        .filter(Boolean);
      return targetPadatList.some(t => existingParts.includes(t));
    });

    if (bentrokKelas) {
      alert(
        `[DITOLAK] Nama kelas "${kelasSimpan}" sudah pernah dijadwalkan!\n\n` +
        `Detail jadwal yang sudah terdaftar:\n` +
        `- Kelas: ${bentrokKelas.nama_kelas}\n` +
        `- Jenis Tes: ${bentrokKelas.jenis_tes}\n` +
        `- Tanggal: ${bentrokKelas.tanggal}\n` +
        `- Sesi: ${bentrokKelas.sesi}\n` +
        `- Ruang Lab: ${bentrokKelas.ruang_lab}\n` +
        `- Status: ${bentrokKelas.status}\n\n` +
        `Satu nama kelas tidak dapat dijadwalkan lebih dari satu kali.`
      );
      return;
    }

    // 2. VALIDASI KETAT LAB & SESI PADA TANGGAL YANG SAMA
    const sesiAktifList = (semuaJadwalLog || []).filter(
      s => s.tanggal === tanggal && s.sesi === sesi
    );

    const labSudahDipakai = sesiAktifList.find(s => s.ruang_lab === ruangLabDipilih);
    if (labSudahDipakai) {
      alert(`[DITOLAK] ${ruangLabDipilih} pada tanggal ${tanggal} (${sesi}) sudah digunakan oleh kelas "${labSudahDipakai.nama_kelas}" (${labSudahDipakai.jenis_tes})!`);
      return;
    }

    // 3. VALIDASI PASANGAN LAB (Lab A & Lab B tidak boleh sama-sama 30 penuh)
    const labLain = sesiAktifList.find(s => s.ruang_lab !== ruangLabDipilih);
    if (labLain && labLain.jumlah_mhs === 30 && jumlahDipilih === 30) {
      alert(`[DITOLAK] Aturan UPA Bahasa: Lab pasangan (${labLain.ruang_lab}) sudah berisi 30 mahasiswa penuh.`);
      return;
    }

    const infoSemester = semesterDipilih ? ` (Semester ${semesterDipilih})` : '';
    if (!confirm(`Yakin ingin mengunci ${jumlahDipilih} mahasiswa ke sesi ${sesi} (${ruangLabDipilih}) sebagai kelas "${kelasSimpan}"${infoSemester}?`)) {
      return;
    }

    const { data: jadwalData, error: jadwalErr } = await window.supabaseClient
      .from('jadwal_log')
      .insert([{
        jenis_tes: jenisTes,
        tanggal: tanggal,
        sesi: sesi,
        ruang_lab: ruangLabDipilih,
        nama_kelas: kelasSimpan,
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
      nama_kelas: kelasSimpan,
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

    if (inputKelasJadwal) inputKelasJadwal.value = '';
    alert(`Sesi ujian berhasil dikunci sebagai kelas "${kelasSimpan}"!`);

    tutupDetailKelas(true);
    await loadAntreanDariSupabase();
    await loadHistoriJadwalDariSupabase();

  } catch (err) {
    alert('Gagal mengunci sesi ujian: ' + err.message);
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
        <td class="px-4 py-3 text-xs font-bold text-polnes-dark border-r border-slate-100">${item.jenis_tes}</td>
        <td class="px-4 py-3 text-xs font-semibold text-slate-700 border-r border-slate-100">${item.nama_kelas}</td>
        <td class="px-4 py-3 text-xs text-slate-600 border-r border-slate-100">${item.tanggal}</td>
        <td class="px-4 py-3 text-xs font-medium text-sky-700 border-r border-slate-100">${item.sesi}</td>
        <td class="px-4 py-3 text-xs font-bold text-emerald-600 border-r border-slate-100">${item.ruang_lab}</td>
        <td class="px-4 py-3 text-xs text-center font-bold border-r border-slate-100">${item.jumlah_mhs}</td>
        <td class="px-4 py-3 text-xs border-r border-slate-100 text-center">
          <span class="bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded text-[10px] font-bold uppercase">${item.status}</span>
        </td>
        <td class="px-4 py-3 text-xs">
          <div class="flex items-center justify-center gap-1.5">
            <button onclick="bukaPreviewPDF(${item.id})" class="px-2.5 py-1.5 bg-rose-500 hover:bg-rose-600 text-white rounded-lg text-[10px] font-bold transition-all shadow-sm flex items-center gap-1">
              <i class="ri-file-pdf-line"></i> PDF
            </button>
            <button onclick="hapusHistoriJadwal(${item.id})" class="px-2 py-1.5 bg-slate-200 hover:bg-rose-500 hover:text-white text-slate-600 rounded-lg text-[10px] transition-all">
              <i class="ri-delete-bin-line"></i>
            </button>
          </div>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    console.error('Gagal memuat histori jadwal:', err);
  }
}

async function hapusHistoriJadwal(id) {
  if (!confirm('Hapus histori sesi ini? Peserta di dalam sesi ini juga akan dihapus.')) return;
  try {
    await window.supabaseClient.from('peserta_ujian').delete().eq('jadwal_id', id);
    const { error } = await window.supabaseClient.from('jadwal_log').delete().eq('id', id);
    if (error) throw error;
    await loadHistoriJadwalDariSupabase();
    alert('Histori berhasil dihapus.');
  } catch (err) {
    alert('Gagal menghapus: ' + err.message);
  }
}

/**
 * Helper memuat logo POLNES secara asinkron dan mempertahankan rasio asli gambar
 * agar tidak gepeng/tertekan saat dimasukkan ke PDF
 */
function muatLogoProporsional(sources = ['./img/polnes.png', './img/logo-polnes.png']) {
  return new Promise((resolve) => {
    let idx = 0;

    const cobaBerikutnya = () => {
      if (idx >= sources.length) {
        resolve(null);
        return;
      }

      const src = sources[idx++];
      const img = new Image();

      img.onload = () => {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        if (!w || !h) {
          cobaBerikutnya();
          return;
        }

        try {
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0);
          resolve({
            dataUrl: canvas.toDataURL('image/png'),
            width: w,
            height: h
          });
        } catch (err) {
          // Fallback jika canvas terkendala (mis. dibuka lewat file://)
          resolve({
            dataUrl: src,
            width: w,
            height: h
          });
        }
      };

      img.onerror = () => cobaBerikutnya();
      img.src = src;
    };

    cobaBerikutnya();
  });
}

// --- GENERATE BERITA ACARA PDF (1 HALAMAN PENUH, KOP LENGKAP & LOGO PROPORSIONAL) ---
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
      alert('Data sesi tidak ditemukan.');
      return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('p', 'mm', 'a4');

    // === 1. LOGO PROPORSIONAL (TIDAK GEPENG) ===
    const logoInfo = await muatLogoProporsional();
    const logoX = 16;
    const logoAreaTop = 9;
    const maxLogoW = 24;
    const maxLogoH = 22.5;
    let logoW = 0;

    if (logoInfo) {
      const ratio = logoInfo.width / logoInfo.height;
      let logoH = maxLogoH;
      logoW = logoH * ratio;

      if (logoW > maxLogoW) {
        logoW = maxLogoW;
        logoH = logoW / ratio;
      }

      const logoY = logoAreaTop + (maxLogoH - logoH) / 2;
      try {
        doc.addImage(logoInfo.dataUrl, 'PNG', logoX, logoY, logoW, logoH);
      } catch (err) {
        logoW = 0;
      }
    }

    // Pusatkan teks kop di area sebelah kanan logo (atau tengah halaman jika logo tidak termuat)
    const textCenterX = logoW > 0 ? (logoX + logoW + 195) / 2 : 105;

    // === 2. TEKS KOP SURAT LENGKAP ===
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.text('KEMENTERIAN PENDIDIKAN, KEBUDAYAAN, RISET, DAN TEKNOLOGI', textCenterX, 12, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.text('POLITEKNIK NEGERI SAMARINDA', textCenterX, 17, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text('UPT. BAHASA', textCenterX, 21.8, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.text('Jalan Dr. Ciptomangunkusumo Kampus Gunung Panjang Samarinda', textCenterX, 25.8, { align: 'center' });
    doc.text('Telepon : PABX (0541) 260588 - 260553 - 262018  FAX (0541) 260355', textCenterX, 29.0, { align: 'center' });
    doc.text('Website: www.polnes.ac.id   Email : polnes@polnes.ac.id', textCenterX, 32.2, { align: 'center' });

    // Garis ganda kop surat (rapi di bawah baris Website & Email)
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.7);
    doc.line(15, 34.8, 195, 34.8);
    doc.setLineWidth(0.2);
    doc.line(15, 35.8, 195, 35.8);

    // === 3. JUDUL BERITA ACARA ===
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('BERITA ACARA & DAFTAR HADIR PELAKSANAAN UJIAN', 105, 41.5, { align: 'center' });
    doc.setFontSize(8.5);
    doc.text(`JENIS TES: ${(jadwalData.jenis_tes || '').toUpperCase()}`, 105, 45.8, { align: 'center' });

    // === 4. METADATA SESI (TITIK DUA RATA VERTIKAL) ===
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const startY = 51.0;

    doc.text('Hari / Tanggal', 15, startY);
    doc.text(`: ${jadwalData.tanggal}`, 39, startY);

    doc.text('Ruang Lab', 122, startY);
    doc.text(`: ${jadwalData.ruang_lab}`, 145, startY);

    doc.text('Waktu Sesi', 15, startY + 4.5);
    doc.text(`: ${jadwalData.sesi}`, 39, startY + 4.5);

    doc.text('Kelas Peserta', 122, startY + 4.5);
    doc.text(`: ${jadwalData.nama_kelas}`, 145, startY + 4.5);

    // === 5. TABEL DAFTAR HADIR ===
    const tableRows = pesertaData.map((p, index) => [
      index + 1, p.nim, p.nama, p.program_studi || '-', p.id_meja, ''
    ]);

    const autoTableFn = doc.autoTable || window.jspdf.jsAutoTable;
    if (typeof autoTableFn === 'function') {
      doc.autoTable({
        startY: startY + 8,
        margin: { left: 15, right: 15 },
        head: [['NO', 'NIM', 'NAMA MAHASISWA', 'PRODI', 'ID MEJA', 'TANDA TANGAN']],
        body: tableRows,
        theme: 'grid',
        headStyles: { fillColor: [16, 195, 93], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center', fontSize: 7.5, cellPadding: 1.2 },
        columnStyles: {
          0: { cellWidth: 8, halign: 'center' },
          1: { cellWidth: 24, halign: 'center' },
          2: { cellWidth: 52 },
          3: { cellWidth: 42, fontSize: 6.5 },
          4: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
          5: { cellWidth: 36 }
        },
        styles: { fontSize: 7.5, cellPadding: 0.9 }
      });
    } else {
      throw new Error('Library autoTable tidak terdeteksi.');
    }

    // === 6. TANDA TANGAN PENGAWAS ===
    const finalY = doc.lastAutoTable ? doc.lastAutoTable.finalY + 6 : startY + 45;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text('Samarinda, ' + new Date().toLocaleDateString('id-ID'), 135, finalY);
    doc.text('Pengawas Ujian,', 135, finalY + 4);
    doc.setFont('helvetica', 'bold');
    doc.text('(_________________________)', 130, finalY + 18);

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
    alert('Gagal membuat dokumen PDF: ' + err.message);
  }
}

function tutupPreviewPDF() {
  const modal = document.getElementById('pdfPreviewModal');
  if (modal) modal.classList.add('hidden');
}