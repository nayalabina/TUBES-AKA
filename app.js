const $ = id => document.getElementById(id);
let sink = 0, rows = [], dt = null, grp = null, charts = {};

/* ---------- Algoritma ---------- */
function gcdIter(a, b) { while (b !== 0) { const t = a % b; a = b; b = t; } return a; }
function gcdRec(a, b) { return b === 0 ? a : gcdRec(b, a % b); }
function gcdIterB(a, b) { while (b !== 0n) { const t = a % b; a = b; b = t; } return a; }
function gcdRecB(a, b) { return b === 0n ? a : gcdRecB(b, a % b); }
function steps(a, b, z) { let s = 0; while (b !== z) { const t = a % b; a = b; b = t; s++; } return s; }

/* ---------- Data ---------- */
let seed = 12345;
const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const simulated = Array.from({ length: 20000 }, () => 10 + Math.floor(rnd() * 261));
const getData = () => dt || simulated;

function splitCsv(line) {
  const out = []; let cur = '', quote = false;
  for (const ch of line) {
    if (ch === '"') quote = !quote;
    else if (ch === ',' && !quote) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

$('csv').onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  const lines = (await file.text()).split(/\r?\n/);
  const head = splitCsv(lines[0]).map(s => s.trim());
  const idx = head.indexOf('Delivery_Time');
  if (idx < 0) { $('info').textContent = 'Kolom Delivery_Time tidak ditemukan.'; return; }
  dt = [];
  const gk = ['Area', 'Traffic', 'Vehicle', 'Category'], gi = gk.map(k => head.indexOf(k));
  grp = { Area: [], Traffic: [], Vehicle: [], Category: [] };
  for (let k = 1; k < lines.length; k++) {
    const row = splitCsv(lines[k]);
    const v = parseInt(row[idx]);
    if (v > 0) { dt.push(v); gk.forEach((key, j) => grp[key].push(gi[j] >= 0 ? (row[gi[j]] || '').trim() : '')); }
  }
  $('info').textContent = `Dataset dimuat: ${dt.length} baris.`;
  $('hasilUji').textContent = ''; $('hasilData').textContent = ''; $('tblRute').tBodies[0].innerHTML = '';
};
const updateInfo = () => { if (!dt) $('info').textContent = 'Belum ada CSV: memakai data simulasi (10 sampai 270 menit).'; };

/* ---------- Input bilangan besar ---------- */
const randDigits = d => {
  let s = String(1 + Math.floor(rnd() * 9));
  for (let i = 1; i < d; i++) s += Math.floor(rnd() * 10);
  return BigInt(s);
};
const fibs = [0n, 1n];
const fib = k => { while (fibs.length <= k) fibs.push(fibs.at(-1) + fibs.at(-2)); return fibs[k]; };
function makePair(sc, d) {
  if (sc === 'average') return [randDigits(d), randDigits(d)];
  if (sc === 'best') {
    const b = randDigits(Math.max(1, d - 1));
    return [b * (d > 1 ? 1n + BigInt(Math.floor(rnd() * 8)) : 1n), b];
  }
  return worstPair(d);
}
function fibPairFast(k) {          // [F(k), F(k+1)] dengan fast doubling
  if (k === 0) return [0n, 1n];
  const [a, b] = fibPairFast(k >> 1);
  const c = a * (2n * b - a), e = a * a + b * b;
  return k & 1 ? [e, c + e] : [c, e];
}
function worstPair(d) {            // Fibonacci berurutan; F(k) tepat d digit
  if (d < 2) return [2n, 1n];
  let k = Math.max(2, Math.floor((d - 1 + 0.349485) / 0.2089876));
  const len = x => x.toString().length;
  while (len(fibPairFast(k)[0]) < d) k++;
  while (len(fibPairFast(k)[0]) > d) k--;
  while (len(fibPairFast(k - 1)[0]) === d) k--;
  const [f, g] = fibPairFast(k);
  return [g, f];
}

/* ---------- Pengukuran ---------- */
const sleep = () => new Promise(r => setTimeout(r, 0));
function timeIt(run) {            // median ms per eksekusi dari 5 percobaan
  run(1);
  let reps = 1, el;
  for (;;) {
    const t = performance.now(); run(reps); el = performance.now() - t;
    if (el >= 15 || reps >= 1e6) break;
    reps *= 2;
  }
  const s = [el / reps];
  for (let i = 0; i < 4; i++) { const t = performance.now(); run(reps); s.push((performance.now() - t) / reps); }
  return s.sort((a, b) => a - b)[2];
}
const runData = (fn, A, B, n) => reps => {
  let x = 0;
  for (let r = 0; r < reps; r++) for (let i = 0; i < n; i++) x += fn(A[i], B[i]);
  sink = x;
};
const runBig = (fn, a, b) => reps => { let x = 0n; for (let r = 0; r < reps; r++) x += fn(a, b); sink = x; };

/* ---------- Validasi input ---------- */
const MAX_PAIRS = 5000000, MAX_DIGITS = 20000;
function parseSizes(txt, max, unit) {
  const parts = txt.split(',').map(s => s.trim()).filter(Boolean);
  if (!parts.length) return { error: 'Isi ukuran input terlebih dahulu.' };
  const bad = parts.filter(s => !/^\d+$/.test(s) || parseInt(s) < 1);
  if (bad.length) return { error: `Nilai tidak valid: ${bad.join(', ')}. Isi bilangan bulat positif, pisahkan dengan koma.` };
  const v = [...new Set(parts.map(Number))].sort((a, b) => a - b);
  if (v.at(-1) > max) return { error: `Ukuran maksimum ${max.toLocaleString('id-ID')} ${unit} agar browser tidak hang.` };
  return { v };
}

/* ---------- Jalankan ---------- */
$('run').onclick = async () => {
  const algo = $('algo').value, mode = $('mode').value, sc = $('sc').value;
  const ps = mode === 'data' ? parseSizes($('sizes').value, MAX_PAIRS, 'pasangan') : parseSizes($('sizes').value, MAX_DIGITS, 'digit');
  if (ps.error) { $('status').textContent = ps.error; return; }
  const sizes = ps.v;
  const scList = mode === 'data' ? ['-'] : (sc === 'all' ? ['average', 'best', 'worst'] : [sc]);
  const d = getData();
  updateInfo();
  $('run').disabled = true;
  rows = [];

  for (const s of scList) for (const n of sizes) {
    $('status').textContent = `Mengukur ukuran ${n}${s === '-' ? '' : ' (' + s + ')'}...`;
    await sleep();
    const r = { n, sc: s, ti: null, tr: null, st: 0, status: 'OK' };
    if (mode === 'data') {
      const A = new Int32Array(n), B = new Int32Array(n), m = d.length;
      for (let i = 0; i < n; i++) { A[i] = d[(2 * i) % m]; B[i] = d[(2 * i + 1) % m]; }
      if (2 * n > m) r.status = 'OK (data diulang)';
      for (let i = 0; i < n; i++) r.st += steps(A[i], B[i], 0);
      if (algo !== 'rec') r.ti = timeIt(runData(gcdIter, A, B, n));
      if (algo !== 'iter') {
        try { r.tr = timeIt(runData(gcdRec, A, B, n)); } catch (e) { r.status = 'Stack overflow (rekursif)'; }
      }
    } else {
      const [a, b] = makePair(s, n);
      r.st = steps(a, b, 0n);
      if (algo !== 'rec') r.ti = timeIt(runBig(gcdIterB, a, b));
      if (algo !== 'iter') {
        try {
          if (gcdRecB(a, b) !== gcdIterB(a, b)) r.status = 'Hasil berbeda!';
          r.tr = timeIt(runBig(gcdRecB, a, b));
        } catch (e) { r.status = 'Stack overflow (rekursif)'; }
      }
    }
    rows.push(r);
  }
  render(mode, algo);
  $('status').textContent = 'Selesai.';
  $('run').disabled = false;
  $('exp').disabled = false;
};

/* ---------- Tabel, kesimpulan, grafik ---------- */
const fmt = v => v == null ? '-' : v.toFixed(6);
const whiteBg = { id: 'whiteBg', beforeDraw(c) { const x = c.ctx; x.save(); x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.restore(); } };
const SC_COLOR = { best: '#16a34a', average: '#2563eb', worst: '#dc2626' };

function conclude() {
  const p = rows.filter(r => r.ti && r.tr);
  let t = '';
  if (p.length) {
    const avg = p.reduce((s, r) => s + r.tr / r.ti, 0) / p.length;
    t = avg >= 1
      ? `Rata-rata, iteratif ${avg.toFixed(2)}× lebih cepat dari rekursif pada ${p.length} titik ukur.`
      : `Rata-rata, rekursif ${(1 / avg).toFixed(2)}× lebih cepat dari iteratif pada ${p.length} titik ukur.`;
  }
  const so = rows.filter(r => r.status.startsWith('Stack'));
  if (so.length) t += ` Rekursif gagal (stack overflow) pada ukuran ${so.map(r => r.n).join(', ')}.`;
  $('kesimpulan').textContent = t;
}

function render(mode, algo) {
  const digit = mode === 'digit';
  $('thN').textContent = digit ? 'Digit' : 'Pasangan';
  $('thSc').hidden = !digit;
  $('tbl').tBodies[0].innerHTML = rows.map(r => {
    const ratio = r.ti && r.tr ? (r.tr / r.ti).toFixed(2) + '×' : '-';
    return `<tr><td>${r.n}</td><td ${digit ? '' : 'hidden'}>${r.sc}</td><td>${fmt(r.ti)}</td><td>${fmt(r.tr)}</td><td>${ratio}</td><td>${r.st}</td><td class="${r.status.startsWith('OK') ? '' : 'bad'}">${r.status}</td></tr>`;
  }).join('');
  conclude();

  const groups = [...new Set(rows.map(r => r.sc))];
  const log = $('log').checked;
  const xTitle = digit ? 'Jumlah digit' : 'Jumlah pasangan data';
  const tag = g => g === '-' ? '' : ` (${g})`;
  const tickFmt = log ? { callback: v => { const m = Math.round(v / 10 ** Math.floor(Math.log10(v)) * 1e6) / 1e6; return [1, 2, 5].includes(m) ? String(Number(v.toPrecision(3))) : ''; } } : {};
  const options = (title, yTitle) => ({
    responsive: true, maintainAspectRatio: false,
    plugins: { title: { display: true, text: title } },
    scales: {
      x: { type: log ? 'logarithmic' : 'linear', ticks: tickFmt, title: { display: true, text: xTitle } },
      y: { type: log ? 'logarithmic' : 'linear', ticks: tickFmt, title: { display: true, text: yTitle } }
    }
  });
  const draw = (id, cfg) => { if (charts[id]) charts[id].destroy(); cfg.plugins = [whiteBg]; charts[id] = new Chart($(id), cfg); };

  const timeSets = [];
  for (const g of groups) {
    const sub = rows.filter(r => r.sc === g);
    if (algo !== 'rec') { const c = g === '-' ? '#2563eb' : SC_COLOR[g]; timeSets.push({ label: 'Iteratif' + tag(g), data: sub.map(r => ({ x: r.n, y: r.ti })), borderColor: c, backgroundColor: c, tension: .2 }); }
    if (algo !== 'iter') { const c = g === '-' ? '#ea580c' : SC_COLOR[g]; timeSets.push({ label: 'Rekursif' + tag(g), data: sub.map(r => ({ x: r.n, y: r.tr })), borderColor: c, backgroundColor: c, borderDash: [6, 4], tension: .2 }); }
  }
  draw('cTime', { type: 'line', data: { datasets: timeSets }, options: options('Running time', 'Waktu (ms)') });
  draw('cSteps', {
    type: 'line',
    data: { datasets: groups.map(g => { const c = g === '-' ? '#111827' : SC_COLOR[g]; return { label: 'Langkah' + tag(g), data: rows.filter(r => r.sc === g).map(r => ({ x: r.n, y: r.st })), borderColor: c, backgroundColor: c, tension: .2 }; }) },
    options: options('Jumlah langkah (iterasi modulo)', 'Langkah')
  });
}
$('log').onchange = () => rows.length && render($('mode').value, $('algo').value);

/* ---------- Unduh PNG & CSV ---------- */
document.querySelectorAll('[data-png]').forEach(btn => btn.onclick = () => {
  const c = charts[btn.dataset.png];
  if (!c) return;
  const a = document.createElement('a');
  a.href = c.toBase64Image(); a.download = btn.dataset.png + '.png'; a.click();
});
$('exp').onclick = () => {
  const head = 'ukuran,skenario,iteratif_ms,rekursif_ms,langkah,status\n';
  const body = rows.map(r => [r.n, r.sc, r.ti == null ? '' : r.ti.toFixed(6), r.tr == null ? '' : r.tr.toFixed(6), r.st, r.status].join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([head + body], { type: 'text/csv' }));
  a.download = 'hasil_running_time.csv'; a.click();
};

/* ---------- Ganti jenis input ---------- */
$('mode').onchange = () => {
  const data = $('mode').value === 'data';
  $('scBox').hidden = data; $('csvBox').hidden = !data;
  $('sizes').value = data ? '1,10,100,500,1000,2500,5000,7500,10000' : '1,5,10,25,50,100,250,500,1000';
  $('sizesLbl').textContent = data ? 'Ukuran input (jumlah pasangan, maks 5.000.000, pisahkan koma)' : 'Ukuran input (jumlah digit, maks 20.000, pisahkan koma)';
};

/* ---------- Studi kasus FPB dan KPK ---------- */
$('kasus').onclick = () => {
  const parts = $('intervals').value.split(',').map(x => x.trim()).filter(Boolean);
  if (parts.length < 2 || parts.some(x => !/^\d+$/.test(x) || BigInt(x) < 1n)) {
    $('hasilKasus').textContent = 'Isi minimal dua interval berupa bilangan bulat positif, pisahkan dengan koma.'; return;
  }
  const v = parts.map(BigInt);
  let g = v[0], l = v[0];
  for (const x of v.slice(1)) { g = gcdIterB(g, x); l = l / gcdIterB(l, x) * x; }
  const jam = (Number(l) / 60).toFixed(1);
  $('hasilKasus').textContent = `FPB = ${g} menit: interval terbesar yang membagi semua interval rute, sehingga jadwal bisa diselaraskan per ${g} menit. KPK = ${l} menit (${jam} jam): semua rute berangkat bersamaan lagi setiap ${l} menit.`;
};

/* ---------- Studi kasus dari dataset ---------- */
$('hitungData').onclick = () => {
  const out = $('hasilData');
  if (!dt || !grp) { out.textContent = 'Muat file CSV dataset terlebih dahulu (tombol di bagian Pengaturan).'; return; }
  const by = $('groupBy').value, minN = Math.max(1, parseInt($('minData').value) || 1);
  const keys = by === 'AreaTraffic' ? ['Area', 'Traffic'] : [by];
  const kosong = v => !v || v.toLowerCase() === 'nan';
  const map = new Map();
  let skipped = 0;
  for (let i = 0; i < dt.length; i++) {
    const vals = keys.map(k => grp[k][i]);
    if (vals.some(kosong)) { skipped++; continue; }
    const name = vals.join(' / ');
    if (!map.has(name)) map.set(name, []);
    map.get(name).push(dt[i]);
  }
  const routes = [...map].map(([name, a]) => {
    a.sort((x, y) => x - y);
    const m = a.length >> 1, med = a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
    return { name, n: a.length, med: Math.round(med) };
  }).filter(r => r.n >= minN).sort((x, y) => y.n - x.n);
  $('tblRute').tBodies[0].innerHTML = routes.map(r => `<tr><td>${r.name}</td><td>${r.n}</td><td>${r.med}</td></tr>`).join('');
  if (routes.length < 2) { out.textContent = 'Kurang dari 2 rute memenuhi syarat. Turunkan minimal data per rute atau ganti pengelompokan.'; return; }

  const v = routes.map(r => BigInt(r.med));
  let gi = v[0], gr = v[0], l = v[0];
  for (const x of v.slice(1)) { gi = gcdIterB(gi, x); gr = gcdRecB(gr, x); l = l / gcdIterB(l, x) * x; }
  const menit = Number(l);
  $('intervals').value = routes.map(r => r.med).join(',');
  $('hasilKasus').textContent = '';   // hasil manual lama sudah tidak sesuai interval baru
  out.textContent =
    `${routes.length} rute dari ${dt.length - skipped} baris (${skipped} baris dilewati karena nilai kelompok kosong). Median dibulatkan ke menit terdekat.\n` +
    `FPB = ${gi} menit (iteratif) dan ${gr} menit (rekursif), ${gi === gr ? 'hasil cocok' : 'HASIL BERBEDA'}: semua jadwal rute bisa disusun pada slot dasar ${gi} menit.\n` +
    `KPK = ${l} menit (${(menit / 60).toFixed(1)} jam, ${(menit / 1440).toFixed(1)} hari): semua rute selaras kembali setiap siklus ini.`;
};

/* ---------- Langkah Euclid (bilangan bebas) ---------- */
$('trace').onclick = () => {
  const ta = $('ta').value.trim(), tb = $('tb').value.trim();
  if (!/^\d+$/.test(ta) || !/^\d+$/.test(tb) || ta.length > 5000 || tb.length > 5000) {
    $('hasilTrace').textContent = 'Isi a dan b dengan bilangan bulat tak negatif (maksimum 5.000 digit).'; return;
  }
  let a = BigInt(ta), b = BigInt(tb);
  if (a === 0n && b === 0n) { $('hasilTrace').textContent = 'a dan b tidak boleh keduanya 0.'; return; }
  const gi = gcdIterB(a, b);
  let gr; try { gr = gcdRecB(a, b); } catch (e) { gr = 'stack overflow'; }
  let i = 0, html = '';
  while (b !== 0n) {
    const r = a % b;
    if (i < 200) html += `<tr><td>${i + 1}</td><td>${a}</td><td>${b}</td><td>${r}</td></tr>`;
    i++; a = b; b = r;
  }
  $('ttrace').tBodies[0].innerHTML = html;
  $('hasilTrace').textContent = `FPB = ${gi} (iteratif), ${gr} (rekursif); ${i} langkah.` + (i > 200 ? ' Tabel menampilkan 200 langkah pertama.' : '');
};

/* ---------- Lingkungan uji ---------- */
$('env').textContent = `Browser: ${navigator.userAgent} | Inti CPU: ${navigator.hardwareConcurrency || '?'} | RAM perkiraan: ${navigator.deviceMemory ? navigator.deviceMemory + ' GB' : 'tidak tersedia'} | Dibuka: ${new Date().toLocaleString('id-ID')}`;
updateInfo();

/* ---------- Uji kebenaran ---------- */
$('uji').onclick = () => {
  const s0 = seed;                        // jaga urutan acak pengukuran tetap sama
  const d = getData(), n = Math.floor(d.length / 2);
  const naive = (a, b) => { for (let g = Math.min(a, b); g > 0; g--) if (a % g === 0 && b % g === 0) return g; return Math.max(a, b); };

  // 1. Pasangan data: iteratif = rekursif = pembanding (cari pembagi terbesar satu per satu)
  let ok = 0, bad = 0;
  for (let i = 0; i < n; i++) {
    const a = d[2 * i], b = d[2 * i + 1], gi = gcdIter(a, b);
    const good = gi === gcdRec(a, b) && (Math.max(a, b) > 100000 || gi === naive(a, b));
    good ? ok++ : bad++;
  }

  // 2. Bilangan besar: hasil sama, membagi kedua bilangan, dan sisa hasil bagi saling prima
  const big = [];
  for (const sc of ['average', 'best', 'worst']) for (const dg of [1, 5, 10, 25, 50, 100, 200]) big.push(makePair(sc, dg));
  for (let i = 0; i < 200; i++) big.push([randDigits(1 + i % 100), randDigits(1 + i % 100)]);
  let okB = 0, badB = 0;
  for (const [a, b] of big) {
    const g = gcdIterB(a, b);
    const good = g === gcdRecB(a, b) && g > 0n && a % g === 0n && b % g === 0n && gcdIterB(a / g, b / g) === 1n;
    good ? okB++ : badB++;
  }
  seed = s0;

  // 3. Kasus tepi dengan jawaban yang diketahui
  const edge = [[48, 18, 6], [17, 5, 1], [100, 0, 100], [0, 7, 7], [1, 1, 1], [270, 10, 10], [120, 165, 15], [5, 5, 5]];
  let okE = 0, badE = 0;
  for (const [a, b, g] of edge) (gcdIter(a, b) === g && gcdRec(a, b) === g) ? okE++ : badE++;

  const sumber = dt ? 'dataset CSV' : 'data simulasi (belum ada CSV)';
  const semua = bad + badB + badE === 0;
  $('hasilUji').textContent =
    `Pasangan data (${sumber}): ${n} diuji, ${ok} cocok, ${bad} salah.\n` +
    `Bilangan besar (sampai 200 digit, termasuk best, average, worst): ${big.length} diuji, ${okB} cocok, ${badB} salah.\n` +
    `Kasus tepi: ${edge.length} diuji, ${okE} cocok, ${badE} salah.\n` +
    (semua ? 'Kesimpulan: semua hasil benar.' : 'Kesimpulan: ADA hasil yang salah, periksa algoritma.');
};