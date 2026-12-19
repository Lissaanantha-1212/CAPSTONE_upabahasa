/**
 * MODUL PENJADWALAN - UPA BAHASA POLNES (FULL VERSION)
 * - Alur Upload: 1. Upload Excel (multi-sheet) -> 2. Auto-deteksi Program Studi (bisa diubah manual)
 * - Pilihan Semester berada di Panel Detail Kelas dan otomatis mengikuti jenjang Prodi (D4: 1-8, D3: 1-6)
 * - Hapus per kelas di dalam Panel Detail (tidak menghapus kelas lain dalam antrean)
 * - Validasi upload ulang cerdas per sheet/kelas (cek antrean, nama kelas di jadwal_log, & >=80% NIM di peserta_ujian)
 * - Validasi ketat ANTI-DUPLIKAT NAMA KELAS di jadwal_log (lintas tanggal, hari, sesi, lab, & mahasiswa)
 * - Validasi Kapasitas Lab (Maks 30), Validasi Lab & Sesi Terpakai, Pasangan Lab A/B
 * - Ubah Nama Kelas saat akan dikunci (contoh: 1A UPW -> 2A UPW)
 * - PDF Berita Acara 1 Halaman dengan kop surat lengkap & logo proporsional (tidak gepeng)
 */

let uploadedMahasiswaList = [];
let selectedKelasFilter = '';
let activeDetailKelas = '';

// Ambang irisan NIM untuk mendeteksi sheet yang sudah dijadwalkan (meski nama kelas dulu sempat di-rename)
const AMBANG_NIM_SUDAH_TERJADWAL = 0.8;

// Kamus singkatan prodi Polnes (keyword lebih spesifik diletakkan di atas agar tidak salah cocok)
const KAMUS_PRODI_SINGKATAN = [
  { keyword: ['UPW', 'USAHA PERJALANAN WISATA'], match: 'Usaha Perjalanan Wisata', jenjang: 'D4' },
  { keyword: ['PAR', 'PARIWISATA'], match: 'Pariwisata', jenjang: 'D3' },
  { keyword: ['HTL', 'PERHOTELAN'], match: 'Pengelolaan Perhotelan', jenjang: 'D4' },
  { keyword: ['PDOK', 'PETRO'], match: 'Petro dan Oleo Kimia', jenjang: 'D3' },
  { keyword: ['TKI', 'KIMIA INDUSTRI'], match: 'Teknologi Kimia Industri', jenjang: 'D4' },
  { keyword: ['TIM', 'MULTIMEDIA'], match: 'Teknik Informatika Multimedia', jenjang: 'D4' },
  { keyword: ['TRKBG', 'KONSTRUKSI BANGUNAN GEDUNG'], match: 'Teknologi Rekayasa Konstruksi Bangunan Gedung', jenjang: 'D4' },
  { keyword: ['TRK', 'REKAYASA KOMPUTER'], match: 'Teknologi Rekayasa Komputer', jenjang: 'D4' },
  { keyword: ['TI', 'INFORMATIKA'], match: 'Teknik Informatika', jenjang: 'D3' },
  { keyword: ['TK', 'TEKNIK KOMPUTER'], match: 'Teknik Komputer', jenjang: 'D3' },
  { keyword: ['AKM', 'AKUNTANSI MANAJERIAL'], match: 'Akuntansi Manajerial', jenjang: 'D4' },
  { keyword: ['AK', 'AKUNTANSI'], match: 'Akuntansi', jenjang: 'D3' },
  { keyword: ['KP', 'KEUANGAN PERBANKAN'], match: 'Keuangan Perbankan', jenjang: 'D4' },
  { keyword: ['BD', 'BISNIS DIGITAL'], match: 'Bisnis Digital', jenjang: 'D4' },
  { keyword: ['MP', 'PEMASARAN'], match: 'Manajemen Pemasaran', jenjang: 'D4' },
  { keyword: ['AB', 'ADMINISTRASI BISNIS'], match: 'Administrasi Bisnis', jenjang: 'D3' },
  { keyword: ['TS', 'SIPIL'], match: 'Teknik Sipil', jenjang: 'D3' },
  { keyword: ['RJJ', 'JEMBATAN'], match: 'Rekayasa Jalan dan Jembatan', jenjang: 'D4' },
  { keyword: ['RKBA', 'BANGUNAN AIR'], match: 'Rekayasa Konstruksi Bangunan Air', jenjang: 'D4' },
  { keyword: ['TRPE', 'PEMBANGKIT ENERGI'], match: 'Teknologi Rekayasa Pembangkit Energi', jenjang: 'D4' },
  { keyword: ['TL', 'LISTRIK'], match: 'Teknik Listrik', jenjang: 'D3' },
  { keyword: ['TAB', 'ALAT BERAT'], match: 'Teknik Alat Berat', jenjang: 'D3' },
  { keyword: ['TMPP', 'MESIN PRODUKSI'], match: 'Teknik Mesin Produksi dan Perawatan', jenjang: 'D4' },
  { keyword: ['PPM', 'PERAWATAN'], match: 'Perawatan dan Perbaikan Mesin', jenjang: 'D3' },
  { keyword: ['ARS', 'ARSITEKTUR'], match: 'Arsitektur Bangunan Gedung', jenjang: 'D4' },
  { keyword: ['DPKS', 'KAYU'], match: 'Desain Produk Kayu dan Serat', jenjang: 'D4' },
  { keyword: ['NK', 'NAUTIKA'], match: 'Nautika', jenjang: 'D3' },
  { keyword: ['TEK', 'TEKNIKA'], match: 'Teknika', jenjang: 'D3' },
  { keyword: ['KALK', 'KETATALAKSANAAN'], match: 'Ketatalaksanaan Pelayaran', jenjang: 'D3' }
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
 * Auto-deteksi Program Studi pada dropdown berdasarkan nama file & nama sheet
 */
function autoDetectProdiFromText(fileName, sheetNames = []) {
  const selectProdi = document.getElementById('selectProdi');
  if (!selectProdi) return '';

  const combinedText = `${fileName} ${sheetNames.join(' ')}`.toUpperCase();
  const matchedEntry = KAMUS_PRODI_SINGKATAN.find(item =>
    item.keyword.some(k => new RegExp(`\\b${k}\\b`, 'i').test(combinedText))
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

/**
 * Parser cerdas per sheet:
 * Otomatis mencari baris header (NAMA MAHASISWA & NIM) meski ada baris kosong di atas
 */
function parseMahasiswaDariWorksheet(worksheet, namaKelasSheet, prodiDefault) {
  const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });
  let headerRowIdx = -1;
  let colNim = -1;
  let colNama = -1;

  for (let i = 0; i < Math.min(rows.length, 25); i++) {
    const row = rows[i].map(cell => String(cell || '').trim().toUpperCase());
    const idxNim = row.findIndex(c => c === 'NIM' || c.includes('NIM'));
    const idxNama = row.findIndex(c => c.includes('NAMA'));
    if (idxNim !== -1 && idxNama !== -1) {
      headerRowIdx = i;
      colNim = idxNim;
      colNama = idxNama;
      break;
    }
  }

  // Fallback jika header tidak tertulis eksplisit (format UPW: NO | NAMA | NIM)
  if (headerRowIdx === -1) {
    colNama = 1;
    colNim = 2;
    headerRowIdx = 0;
  }

  const hasil = [];
  for (let i = headerRowIdx + 1; i < rows.length; i++) {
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
      nama_kelas: normalisasiNamaKelasRapi(namaKelasSheet),
      program_studi: prodiDefault
    });
  }

  return hasil;
}

/**
 * Helper validasi upload per sheet/kelas:
 * 1. Belum ada di antrean_mahasiswa (berdasarkan nama kelas)
 * 2. Belum ada di jadwal_log non-remedial (berdasarkan nama kelas)
 * 3. Mayoritas / seluruh NIM (>= 80%) belum terdaftar di peserta_ujian non-remedial
 *    -> Menangkap kasus kelas yang di-rename (contoh: 1A UPW -> 2A UPW)
 * 4. Tidak ada NIM yang masih mengantre di antrean_mahasiswa
 */
async function validasiKelayakanUploadKelas(namaKelasUpper, daftarNim, jadwalReguler, jadwalRegulerMap) {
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
    const nimAntre = [];
    let kelasAntreContoh = '';

    for (const chunk of chunkArray(uniqueNimList, 100)) {
      const { data: antreanNim, error: errAntreanNim } = await window.supabaseClient
        .from('antrean_mahasiswa')
        .select('nim, nama_kelas')
        .in('nim', chunk);

      if (errAntreanNim) throw errAntreanNim;
      if (antreanNim && antreanNim.length > 0) {
        if (!kelasAntreContoh) kelasAntreContoh = antreanNim[0].nama_kelas;
        antreanNim.forEach(a => nimAntre.push(a.nim));
      }
    }

    if (nimAntre.length > 0) {
      return {
        boleh: false,
        pesan: `${nimAntre.length} mahasiswa masih berada di antrean kelas "${kelasAntreContoh}".`
      };
    }
  }

  return { boleh: true };
}

/**
 * Handle Upload Excel Multi-Sheet:
 * 1. Upload file dulu -> sistem auto-deteksi Prodi dari nama file/sheet ke dropdown #selectProdi
 * 2. Tiap sheet diperiksa terhadap antrean_mahasiswa, jadwal_log, & peserta_ujian (NIM)
 *    - Kelas yang sudah dijadwalkan / sudah di antrean otomatis dilewati
 *    - Jika semua sheet dalam file sudah terjadwal/antre -> upload ditolak dengan ringkasan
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

      // 1. Auto-deteksi Program Studi dari nama file & nama sheet (prioritas hasil deteksi file)
      const selectProdi = document.getElementById('selectProdi');
      const prodiTerdeteksi = autoDetectProdiFromText(file.name, sheetNames);
      const prodiFinal = prodiTerdeteksi || (selectProdi ? selectProdi.value : '');

      if (!prodiFinal) {
        alert('Program Studi tidak dapat dideteksi otomatis dari file ini. Silakan pilih Program Studi secara manual di kolom 2, lalu pilih ulang file Excel.');
        resetInputFile();
        return;
      }

      updateOpsiSemesterDariProdi(prodiFinal);

      // Ambil daftar jadwal reguler sekali untuk cek nama kelas & NIM peserta_ujian
      const { data: semuaJadwalLog, error: errJadwal } = await window.supabaseClient
        .from('jadwal_log')
        .select('id, nama_kelas, jenis_tes, tanggal, sesi, ruang_lab, status')
        .order('id', { ascending: false });

      if (errJadwal) throw errJadwal;

      const jadwalReguler = (semuaJadwalLog || []).filter(isJadwalReguler);
      const jadwalRegulerMap = new Map(jadwalReguler.map(j => [j.id, j]));

      // 2. Baca seluruh sheet (tiap nama sheet menjadi nama kelas antrean)
      let totalMasuk = 0;
      let sheetBerhasil = [];
      let sheetDilewati = [];

      for (const sheetName of sheetNames) {
        const worksheet = workbook.Sheets[sheetName];
        const kelasDariSheet = normalisasiNamaKelasRapi(sheetName);
        const parsedMhs = parseMahasiswaDariWorksheet(worksheet, kelasDariSheet, prodiFinal);

        if (parsedMhs.length === 0) continue;

        const daftarNim = parsedMhs.map(m => m.nim);
        const validasi = await validasiKelayakanUploadKelas(
          kelasDariSheet,
          daftarNim,
          jadwalReguler,
          jadwalRegulerMap
        );
        if (!validasi.boleh) {
          sheetDilewati.push(`• ${kelasDariSheet}: ${validasi.pesan}`);
          continue;
        }

        const payload = parsedMhs.map(m => ({
          nim: m.nim,
          nama: m.nama,
          nama_kelas: m.nama_kelas,
          program_studi: m.program_studi
        }));

        const { error } = await window.supabaseClient
          .from('antrean_mahasiswa')
          .insert(payload);

        if (error) {
          sheetDilewati.push(`• ${kelasDariSheet}: Gagal simpan (${error.message})`);
          continue;
        }

        totalMasuk += payload.length;
        sheetBerhasil.push(`${kelasDariSheet} (${payload.length})`);
      }

      if (totalMasuk === 0) {
        let pesanTolak = `[DITOLAK] Tidak ada kelas baru yang diunggah dari file "${file.name}".`;
        if (sheetDilewati.length > 0) {
          pesanTolak += `\n\nSeluruh kelas pada file ini sudah berada di antrean atau sudah dijadwalkan:\n${sheetDilewati.join('\n')}`;
        } else {
          pesanTolak += `\n\nTidak ditemukan baris data mahasiswa yang valid pada file ini.`;
        }
        alert(pesanTolak);
        resetInputFile();
        return;
      }

      let ringkasan = `Upload selesai!\nProgram Studi: ${prodiFinal}\nTotal Mahasiswa Masuk Antrean: ${totalMasuk}`;
      if (sheetBerhasil.length > 0) {
        ringkasan += `\n\nSheet Berhasil (${sheetBerhasil.length}):\n${sheetBerhasil.join(', ')}`;
      }
      if (sheetDilewati.length > 0) {
        ringkasan += `\n\nSheet Dilewati (${sheetDilewati.length}):\n${sheetDilewati.join('\n')}`;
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

  // Opsi semester selalu mengikuti #selectProdi di atas; bila kosong, gunakan prodi milik kelas antrean
  const selectProdi = document.getElementById('selectProdi');
  const listKelas = uploadedMahasiswaList.filter(m => m.nama_kelas === namaKelas);
  const prodiKelas = listKelas[0]?.program_studi || '';
  const prodiAktif = (selectProdi && selectProdi.value) ? selectProdi.value : prodiKelas;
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

  const selectedIds = Array.from(checkboxes).map(cb => parseInt(cb.value));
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