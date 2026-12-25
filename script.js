(() => {
  'use strict';

  const STORE_KEY = 'pengacak-kelas-v1';
  const SEP = '\u0001';
  const ABSENT_TAG = ' (tidak hadir)';
  const COOLDOWN_MS = 4000;
  const MAX_TOASTS = 3;
  const HARI = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const TOAST_ICONS = { ok: '✓', err: '×', warn: '!', info: 'i' };

  const $ = (id) => document.getElementById(id);
  const activeCooldowns = new WeakSet();
  let savedDocTitle = null;

  // <SOLVER>
  function rndInt(max) {
    const lim = Math.floor(0x100000000 / max) * max;
    const a = new Uint32Array(1);
    do { crypto.getRandomValues(a); } while (a[0] >= lim);
    return a[0] % max;
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = rndInt(i + 1);
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function pairKey(a, b) {
    return a < b ? a + SEP + b : b + SEP + a;
  }

  function groupSig(g) {
    return g.slice().sort().join(SEP);
  }

  function splitSizes(n, k) {
    const base = Math.floor(n / k);
    const extra = n % k;
    const sizes = [];
    for (let i = 0; i < k; i++) sizes.push(base + (i < extra ? 1 : 0));
    return sizes;
  }

  function emptyHist() {
    return { pairs: {}, groups: {}, tasks: {}, rounds: 0 };
  }

  function solveGroups(names, k, hist, sepPairs, budgetMs, absentSet) {
    const n = names.length;
    const sizes = splitSizes(n, k);
    const sepSet = new Set(sepPairs.map(([a, b]) => pairKey(a, b)));
    const isPresent = (name) => !absentSet.has(name.toLowerCase());

    const groupCost = (g) => {
      let c = 0;
      for (let i = 0; i < g.length; i++) {
        for (let j = i + 1; j < g.length; j++) {
          const key = pairKey(g[i], g[j]);
          // Riwayat pasangan hanya dihitung untuk siswa yang hadir
          if (isPresent(g[i]) && isPresent(g[j])) {
            const times = hist.pairs[key] || 0;
            if (times > 0) c += 10 * times * times;
          }
          // Aturan "jangan disatukan" tetap dijaga untuk semua nama
          if (sepSet.has(key)) c += 1000;
        }
      }
      const present = g.filter(isPresent);
      if (present.length > 1) {
        const rep = hist.groups[groupSig(present)] || 0;
        if (rep > 0) c += 100 * rep;
      }
      return c;
    };

    const build = (order) => {
      const gs = [];
      let p = 0;
      for (const s of sizes) { gs.push(order.slice(p, p + s)); p += s; }
      return gs;
    };

    const t0 = Date.now();
    let best = null;
    let bestCost = Infinity;

    while (best === null || (Date.now() - t0 < budgetMs && bestCost > 0)) {
      const gs = build(shuffle(names));
      const costs = gs.map(groupCost);
      let total = costs.reduce((a, b) => a + b, 0);

      if (k > 1 && total > 0) {
        const iters = 1500;
        for (let it = 0; it < iters && total > 0; it++) {
          const ga = rndInt(k);
          let gb = rndInt(k - 1);
          if (gb >= ga) gb++;
          const ia = rndInt(gs[ga].length);
          const ib = rndInt(gs[gb].length);
          const A = gs[ga].slice();
          const B = gs[gb].slice();
          const tmp = A[ia]; A[ia] = B[ib]; B[ib] = tmp;
          const ca = groupCost(A);
          const cb = groupCost(B);
          const delta = ca + cb - costs[ga] - costs[gb];
          if (delta <= 0) {
            gs[ga] = A; gs[gb] = B;
            costs[ga] = ca; costs[gb] = cb;
            total += delta;
          }
        }
      }

      if (total < bestCost) { bestCost = total; best = gs; }
      if (best !== null && Date.now() - t0 >= budgetMs) break;
    }
    return { groups: best, cost: bestCost };
  }

  function assignTasks(group, tasks, hist, absentSet) {
    const isPresent = (name) => !absentSet.has(name.toLowerCase());
    const present = group.filter(isPresent);

    // Siswa tidak hadir tidak diberi tugas; tugas hanya dibagi ke yang hadir
    if (!tasks.length || !present.length) {
      return group.map((name) => ({ name, task: '', absent: !isPresent(name) }));
    }

    const list = present.map((_, i) => tasks[i % tasks.length]);
    let bestOrder = null;
    let bestCost = Infinity;
    for (let t = 0; t < 300; t++) {
      const order = shuffle(list);
      let c = 0;
      for (let i = 0; i < present.length; i++) {
        const times = hist.tasks[present[i] + SEP + order[i]] || 0;
        c += times * times;
      }
      if (c < bestCost) { bestCost = c; bestOrder = order; }
      if (c === 0) break;
    }

    const assigned = new Map(present.map((name, i) => [name, bestOrder[i]]));
    return group.map((name) => (
      isPresent(name)
        ? { name, task: assigned.get(name) || '', absent: false }
        : { name, task: '', absent: true }
    ));
  }

  function analyze(groups, hist, absentSet) {
    let repPairs = 0;
    let totalPairs = 0;
    let repGroups = 0;
    const isPresent = (name) => !absentSet.has(name.toLowerCase());

    for (const g of groups) {
      // Abaikan siswa tidak hadir saat menghitung statistik pasangan & kelompok
      const present = g.filter(isPresent);
      for (let i = 0; i < present.length; i++) {
        for (let j = i + 1; j < present.length; j++) {
          totalPairs++;
          if ((hist.pairs[pairKey(present[i], present[j])] || 0) > 0) repPairs++;
        }
      }
      if (present.length > 1 && (hist.groups[groupSig(present)] || 0) > 0) repGroups++;
    }
    return { repPairs, totalPairs, repGroups };
  }
  // </SOLVER>

  // ===== State & Penyimpanan Lokal =====
  const defaultState = () => ({
    judul: '',
    nama: '',
    absen: '',
    mode: 'kelompok',
    by: 'jumlah',
    nilai: 6,
    hari: ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'],
    tugas: '',
    pisah: '',
    hist: { kelompok: emptyHist(), piket: emptyHist() }
  });

  let state = defaultState();
  let preview = null;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      state = sanitize(JSON.parse(raw));
    } catch (e) {
      state = defaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch (e) {
      showToast('Penyimpanan di browser gagal (localStorage penuh atau diblokir).', 'err');
    }
  }

  function sanitize(obj) {
    const d = defaultState();
    if (!obj || typeof obj !== 'object') return d;
    const s = Object.assign(d, obj);
    s.nilai = Math.max(1, Math.min(50, parseInt(s.nilai, 10) || 6));
    s.mode = s.mode === 'piket' ? 'piket' : 'kelompok';
    s.by = s.by === 'isi' ? 'isi' : 'jumlah';
    s.hari = Array.isArray(s.hari) ? s.hari.filter((h) => HARI.includes(h)) : d.hari;
    for (const m of ['kelompok', 'piket']) {
      const h = (obj.hist && obj.hist[m]) || {};
      s.hist[m] = {
        pairs: h.pairs && typeof h.pairs === 'object' ? h.pairs : {},
        groups: h.groups && typeof h.groups === 'object' ? h.groups : {},
        tasks: h.tasks && typeof h.tasks === 'object' ? h.tasks : {},
        rounds: Number(h.rounds) || 0
      };
    }
    for (const f of ['judul', 'nama', 'absen', 'tugas', 'pisah']) s[f] = String(s[f] || '');
    return s;
  }

  // ===== Pop Up Toast =====
  function prefersReducedMotion() {
    return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function removeToastNow(el) {
    if (!el || !el.parentNode) return;
    if (el._timer) {
      clearTimeout(el._timer);
      el._timer = null;
    }
    el.parentNode.removeChild(el);
  }

  function dismissToast(el) {
    if (!el || !el.parentNode || el.dataset.closing === '1') return;
    el.dataset.closing = '1';
    if (el._timer) {
      clearTimeout(el._timer);
      el._timer = null;
    }
    if (prefersReducedMotion()) {
      removeToastNow(el);
      return;
    }
    el.classList.add('is-leaving');
    setTimeout(() => removeToastNow(el), 190);
  }

  function showToast(text, type = 'ok', duration) {
    const container = $('toast-container');
    if (!container || !text) return;

    const kind = TOAST_ICONS[type] ? type : 'ok';
    const ms = typeof duration === 'number' ? duration : (kind === 'err' ? 4000 : 3000);

    // Batasi maksimal 3 toast; hapus yang paling lama bila penuh
    while (container.children.length >= MAX_TOASTS) {
      removeToastNow(container.firstElementChild);
    }

    const toast = document.createElement('div');
    toast.className = 'toast ' + kind;
    if (kind === 'err') {
      toast.setAttribute('role', 'alert');
      toast.setAttribute('aria-live', 'assertive');
    } else {
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
    }

    const icon = document.createElement('span');
    icon.className = 'toast-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = TOAST_ICONS[kind];

    const body = document.createElement('span');
    body.className = 'toast-text';
    body.textContent = String(text); // aman dari XSS, tanpa innerHTML

    toast.appendChild(icon);
    toast.appendChild(body);
    toast.addEventListener('click', () => dismissToast(toast));

    container.appendChild(toast);
    toast._timer = setTimeout(() => dismissToast(toast), ms);
  }

  // ===== Helper Cooldown Tombol =====
  function withCooldown(button, ms, handler, options = {}) {
    if (!button) return;
    const captureLabel = (btn) => {
      if (btn && !btn.dataset.baseLabel) btn.dataset.baseLabel = btn.textContent.trim();
    };
    captureLabel(button);

    const linked = Array.isArray(options.linkedButtons) ? options.linkedButtons.filter(Boolean) : [];
    linked.forEach(captureLabel);

    button.addEventListener('click', async (ev) => {
      if (activeCooldowns.has(button)) {
        ev.preventDefault();
        return;
      }

      // Untuk tombol berkonfirmasi: jika dibatalkan, jangan mulai jeda
      if (typeof options.confirm === 'function' && !options.confirm()) {
        return;
      }

      const targets = [button, ...linked];
      const endAt = Date.now() + ms;

      const setLocked = (btn, sec) => {
        btn.disabled = true;
        btn.setAttribute('aria-disabled', 'true');
        const base = btn.dataset.baseLabel || btn.textContent.trim();
        btn.textContent = sec > 0 ? base + ' (' + sec + ')' : base;
      };

      const unlock = (btn) => {
        btn.disabled = false;
        btn.removeAttribute('aria-disabled');
        btn.textContent = btn.dataset.baseLabel || btn.textContent;
        activeCooldowns.delete(btn);
      };

      targets.forEach((btn) => {
        activeCooldowns.add(btn);
        setLocked(btn, Math.ceil(ms / 1000));
      });

      const timer = setInterval(() => {
        const remain = endAt - Date.now();
        if (remain <= 0) {
          clearInterval(timer);
          return;
        }
        const sec = Math.ceil(remain / 1000);
        targets.forEach((btn) => setLocked(btn, sec));
      }, 250);

      try {
        await handler(ev);
      } catch (err) {
        console.error('Kesalahan saat menjalankan aksi:', err);
        showToast('Terjadi kesalahan saat menjalankan aksi.', 'err');
      } finally {
        const left = endAt - Date.now();
        if (left > 0) {
          await new Promise((resolve) => setTimeout(resolve, left));
        }
        clearInterval(timer);
        targets.forEach(unlock);
      }
    });
  }

  // ===== Helper Teks & Daftar Nama =====
  function lines(text) {
    return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  }

  function uniqueNames(list) {
    const seen = new Set();
    const out = [];
    const dup = [];
    for (const n of list) {
      const k = n.toLowerCase();
      if (seen.has(k)) { dup.push(n); continue; }
      seen.add(k);
      out.push(n);
    }
    return { out, dup };
  }

  // BARU: Pecah baris menjadi nama asli dan alasan izin/sakit (kalau ada)
  function parseAbsentEntry(raw) {
    // Format kutip: Budi "izin" atau Citra “ga enak badan”
    const mQuote = raw.match(/^(.+?)\s+["“”'](.+?)["“”']$/);
    if (mQuote) return { name: mQuote[1].trim(), reason: mQuote[2].trim() };

    // Format kurung: Dewi (sakit)
    const mParen = raw.match(/^(.+?)\s*\(([^)]+)\)$/);
    if (mParen) return { name: mParen[1].trim(), reason: mParen[2].trim() };

    // Format tanda hubung berspasi: Andi - izin keluarga
    const mDash = raw.match(/^(.+?)\s+[-–—]\s+(.+)$/);
    if (mDash) return { name: mDash[1].trim(), reason: mDash[2].trim() };

    // Tanpa alasan
    return { name: raw.trim(), reason: '' };
  }

  // DIUBAH: Masukkan nama tidak hadir ke daftar (walau tidak ada di "Daftar nama") & simpan alasannya
  function getRoster() {
    const all = uniqueNames(lines($('nama').value));
    const seen = new Set(all.out.map((n) => n.toLowerCase()));
    const absentSet = new Set();
    const absentReasons = new Map(); // tempat nyimpan alasan tiap siswa

    for (const raw of lines($('absen').value)) {
      const { name, reason } = parseAbsentEntry(raw);
      if (!name) continue;
      const key = name.toLowerCase();
      absentSet.add(key);

      // Simpan alasan hanya jika ada isinya (biar baris tanpa alasan tidak menimpa yang sudah ada)
      if (reason || !absentReasons.has(key)) {
        absentReasons.set(key, reason);
      }

      // Kalau nama belum ada di "Daftar nama", tetap ikutkan ke pengacakan
      if (!seen.has(key)) {
        seen.add(key);
        all.out.push(name);
      }
    }

    const present = [];
    const absent = [];
    for (const name of all.out) {
      if (absentSet.has(name.toLowerCase())) absent.push(name);
      else present.push(name);
    }
    return { all: all.out, present, absent, absentSet, absentReasons, dup: all.dup };
  }

  function readForm() {
    state.judul = $('judul').value.trim();
    state.nama = $('nama').value;
    state.absen = $('absen').value;
    state.mode = document.querySelector('input[name="mode"]:checked').value;
    state.by = document.querySelector('input[name="by"]:checked').value;
    state.nilai = Math.max(1, Math.min(50, parseInt($('nilai').value, 10) || 1));
    state.tugas = $('tugas').value;
    state.pisah = $('pisah').value;
    state.hari = HARI.filter((h) => $('hari-' + h).checked);
  }

  function writeForm() {
    $('judul').value = state.judul;
    $('nama').value = state.nama;
    $('absen').value = state.absen;
    document.querySelector('input[name="mode"][value="' + state.mode + '"]').checked = true;
    document.querySelector('input[name="by"][value="' + state.by + '"]').checked = true;
    $('nilai').value = state.nilai;
    $('tugas').value = state.tugas;
    $('pisah').value = state.pisah;
    HARI.forEach((h) => { $('hari-' + h).checked = state.hari.includes(h); });
    toggleMode();
    updateInfo();
  }

  function toggleMode() {
    const piket = document.querySelector('input[name="mode"]:checked').value === 'piket';
    $('opsi-kelompok').hidden = piket;
    $('opsi-piket').hidden = !piket;
  }

  function updateInfo() {
    const r = getRoster();
    let t = r.present.length + ' nama aktif';
    if (r.absent.length > 0) t += ' (' + r.absent.length + ' tidak hadir)';
    if (r.dup.length) t += '. Nama ganda diabaikan: ' + r.dup.join(', ');
    $('info-nama').textContent = t;

    const h = state.hist[state.mode];
    const np = Object.keys(h.pairs).length;
    $('info-riwayat').textContent = 'Mode ' + state.mode + ': ' + h.rounds + ' putaran terkunci, ' + np + ' pasangan tercatat.';
  }

  function parseSeparate(names) {
    const map = new Map(names.map((n) => [n.toLowerCase(), n]));
    const pairs = [];
    for (const l of lines($('pisah').value)) {
      const parts = l.split(/[,;]/).map((p) => p.trim().toLowerCase()).filter(Boolean);
      const found = parts.map((p) => map.get(p)).filter(Boolean);
      for (let i = 0; i < found.length; i++) {
        for (let j = i + 1; j < found.length; j++) pairs.push([found[i], found[j]]);
      }
    }
    return pairs;
  }

  function resetHasilView(message) {
    const box = $('hasil');
    box.textContent = '';
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = message;
    box.appendChild(empty);
  }

  // ===== Pengacakan =====
  function doShuffle() {
    readForm();
    saveState();

    const roster = getRoster();
    const allNames = roster.all;
    const hist = state.hist[state.mode];
    const sep = parseSeparate(allNames);
    let k;
    let days = [];

    if (allNames.length < 2) {
      showToast('Isi minimal 2 nama.', 'err');
      return;
    }

    if (state.mode === 'kelompok') {
      k = state.by === 'jumlah' ? state.nilai : Math.max(1, Math.round(allNames.length / state.nilai));
      if (k > allNames.length) {
        showToast('Jumlah kelompok melebihi jumlah siswa.', 'err');
        return;
      }
    } else {
      days = state.hari;
      if (!days.length) {
        showToast('Pilih minimal satu hari piket.', 'err');
        return;
      }
      if (days.length > allNames.length) {
        showToast('Jumlah hari melebihi jumlah siswa.', 'err');
        return;
      }
      k = days.length;
    }

    return new Promise((resolve) => {
      setTimeout(() => {
        const res = solveGroups(allNames, k, hist, sep, 600, roster.absentSet);
        const stat = analyze(res.groups, hist, roster.absentSet);
        const sepViolation = sep.some(([a, b]) => res.groups.some((g) => g.includes(a) && g.includes(b)));

        let detail = null;
        if (state.mode === 'piket') {
          const tasks = lines($('tugas').value);
          detail = res.groups.map((g) => assignTasks(g, tasks, hist, roster.absentSet));
        }

        preview = {
          mode: state.mode,
          groups: res.groups,
          days,
          detail,
          stat,
          sepViolation,
          title: state.judul,
          absentSet: new Set(roster.absentSet),
          absentReasons: new Map(roster.absentReasons), // snapshot alasan saat Acak
          absentCount: roster.absent.length
        };

        render();

        if (sepViolation) {
          showToast('Satu aturan "jangan disatukan" tidak bisa dipenuhi dengan pembagian ini.', 'warn', 4000);
        } else {
          showToast('Pratinjau siap. Tekan "Kunci hasil" untuk menyimpan ke riwayat.', 'ok');
        }
        resolve();
      }, 20);
    });
  }

  function label(i) {
    return preview.mode === 'piket' ? preview.days[i] : 'Kelompok ' + (i + 1);
  }

  function dateText() {
    return new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function pdfFilename() {
    const base = (preview.title || (preview.mode === 'piket' ? 'Jadwal Piket' : 'Pembagian Kelompok'))
      .replace(/[\\/:*?"<>|]/g, '')
      .trim()
      .replace(/\s+/g, '-');
    const tgl = dateText().replace(/\s+/g, '-');
    return base + '-' + tgl;
  }

  function restoreDocTitle() {
    if (savedDocTitle !== null) {
      document.title = savedDocTitle;
      savedDocTitle = null;
    }
  }

  // Format penanda tidak hadir lengkap dengan alasannya (kalau ada)
  function absentLabel(name) {
    const reason = preview && preview.absentReasons
      ? preview.absentReasons.get(name.toLowerCase())
      : '';
    return reason ? ' (tidak hadir: ' + reason + ')' : ABSENT_TAG;
  }

  // ===== Render Hasil =====
  function render() {
    const box = $('hasil');
    box.textContent = '';
    const st = $('statistik');
    st.textContent = '';

    const chip = (text, cls) => {
      const c = document.createElement('span');
      c.className = 'chip' + (cls ? ' ' + cls : '');
      c.textContent = text;
      st.appendChild(c);
    };

    const s = preview.stat;
    chip(preview.groups.length + (preview.mode === 'piket' ? ' hari' : ' kelompok'));
    if (preview.absentCount > 0) chip(preview.absentCount + ' tidak hadir');

    if (state.hist[preview.mode].rounds === 0) {
      chip('Belum ada riwayat', '');
    } else if (s.totalPairs === 0) {
      chip('Tidak ada pasangan hadir untuk dibandingkan', '');
    } else {
      chip(
        s.repPairs === 0 ? 'Semua pasangan baru' : s.repPairs + ' dari ' + s.totalPairs + ' pasangan pernah bertemu',
        s.repPairs === 0 ? 'good' : 'warn'
      );
    }
    if (s.repGroups > 0) chip(s.repGroups + ' kelompok identik dengan sebelumnya', 'warn');

    $('judul-cetak').textContent = preview.title || (preview.mode === 'piket' ? 'Jadwal Piket' : 'Pembagian Kelompok');
    $('tanggal-cetak').textContent = dateText();

    const isAbsent = (name) => preview.absentSet.has(name.toLowerCase());

    preview.groups.forEach((g, i) => {
      const card = document.createElement('div');
      card.className = 'card';

      const h = document.createElement('h4');
      h.textContent = label(i);
      card.appendChild(h);

      const list = document.createElement(preview.mode === 'piket' ? 'ul' : 'ol');
      if (preview.mode === 'piket') {
        preview.detail[i].forEach((p) => {
          const li = document.createElement('li');
          if (p.absent) {
            li.className = 'absent';
            li.textContent = p.name;
            const sp = document.createElement('span');
            sp.className = 'task';
            sp.textContent = ' -' + absentLabel(p.name);
            li.appendChild(sp);
          } else {
            li.textContent = p.name;
            if (p.task) {
              const sp = document.createElement('span');
              sp.className = 'task';
              sp.textContent = ' - ' + p.task;
              li.appendChild(sp);
            }
          }
          list.appendChild(li);
        });
      } else {
        g.forEach((n) => {
          const li = document.createElement('li');
          if (isAbsent(n)) {
            li.className = 'absent';
            li.textContent = n + absentLabel(n);
          } else {
            li.textContent = n;
          }
          list.appendChild(li);
        });
      }

      card.appendChild(list);
      box.appendChild(card);
    });

    $('aksi').hidden = false;
    $('detail-wa').hidden = false;
    $('teks-wa').textContent = waText();
  }

  function waText() {
    const out = [];
    const title = (preview.title || (preview.mode === 'piket' ? 'Jadwal Piket' : 'Pembagian Kelompok')).toUpperCase();
    const isAbsent = (name) => preview.absentSet.has(name.toLowerCase());

    out.push('*' + title + '*');
    out.push('_' + dateText() + '_');
    out.push('');

    preview.groups.forEach((g, i) => {
      out.push('*' + label(i) + '*');
      if (preview.mode === 'piket') {
        preview.detail[i].forEach((p) => {
          if (p.absent) out.push('• ' + p.name + ' -' + absentLabel(p.name));
          else out.push('• ' + p.name + (p.task ? ' - ' + p.task : ''));
        });
      } else {
        g.forEach((n, j) => {
          out.push((j + 1) + '. ' + n + (isAbsent(n) ? absentLabel(n) : ''));
        });
      }
      out.push('');
    });

    return out.join('\n').trim();
  }

  // ===== Aksi Tombol =====
  function commit() {
    if (!preview) {
      showToast('Belum ada hasil. Tekan Acak terlebih dahulu.', 'warn');
      return;
    }

    const h = state.hist[preview.mode];
    const isAbsent = (name) => preview.absentSet.has(name.toLowerCase());
    let hasPresent = false;

    preview.groups.forEach((g, i) => {
      // Hanya siswa hadir yang masuk ke riwayat pasangan, kelompok utuh, dan tugas
      const present = g.filter((n) => !isAbsent(n));
      if (present.length > 0) hasPresent = true;

      for (let a = 0; a < present.length; a++) {
        for (let b = a + 1; b < present.length; b++) {
          const key = pairKey(present[a], present[b]);
          h.pairs[key] = (h.pairs[key] || 0) + 1;
        }
      }
      if (present.length > 1) {
        const sig = groupSig(present);
        h.groups[sig] = (h.groups[sig] || 0) + 1;
      }
      if (preview.detail) {
        preview.detail[i].forEach((p) => {
          if (p.absent || !p.task) return;
          const key = p.name + SEP + p.task;
          h.tasks[key] = (h.tasks[key] || 0) + 1;
        });
      }
    });

    if (hasPresent) h.rounds++;
    saveState();
    updateInfo();
    showToast(
      hasPresent
        ? 'Hasil dikunci dan masuk riwayat.'
        : 'Hasil dikunci. Tidak ada siswa hadir yang dicatat ke riwayat.',
      'ok'
    );

    preview = null;
    $('aksi').hidden = true;
    $('detail-wa').hidden = true;
    $('statistik').textContent = '';
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      ta.style.fontSize = '16px';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
      document.body.removeChild(ta);
      return ok;
    }
  }

  async function onCopy() {
    if (!preview) {
      showToast('Belum ada hasil. Tekan Acak terlebih dahulu.', 'warn');
      return;
    }
    const ok = await copyText(waText());
    showToast(
      ok ? 'Teks disalin. Tempel di grup WhatsApp.' : 'Gagal menyalin. Salin manual dari pratinjau.',
      ok ? 'ok' : 'err'
    );
  }

  async function onWhatsApp() {
    if (!preview) {
      showToast('Belum ada hasil. Tekan Acak terlebih dahulu.', 'warn');
      return;
    }
    const text = waText();
    const url = 'https://chat.whatsapp.com' + encodeURIComponent(text);
    if (url.length > 6000) {
      await copyText(text);
      showToast('Teks terlalu panjang untuk tautan WhatsApp, jadi sudah disalin. Tempel manual di grup.', 'err');
      return;
    }
    window.open(url, '_blank', 'noopener');
    showToast('Membuka WhatsApp...', 'ok');
  }

  async function onSavePdf() {
    if (!preview) {
      showToast('Belum ada hasil. Tekan Acak terlebih dahulu.', 'warn');
      return;
    }
    if (savedDocTitle === null) savedDocTitle = document.title;
    document.title = pdfFilename();

    showToast("Pilih 'Simpan sebagai PDF' di dialog yang terbuka.", 'info', 3500);
    await new Promise((resolve) => setTimeout(resolve, 180));

    try {
      window.print();
    } catch (e) {
      restoreDocTitle();
      showToast('Gagal membuka dialog cetak/PDF.', 'err');
    }
  }

  function onResetHist() {
    state.hist[state.mode] = emptyHist();
    saveState();
    updateInfo();
    showToast('Riwayat direset.', 'ok');
  }

  function onClearAll() {
    try { localStorage.removeItem(STORE_KEY); } catch (e) { /* abaikan */ }
    state = defaultState();
    preview = null;
    writeForm();
    resetHasilView('Belum ada hasil. Isi nama lalu tekan Acak.');
    $('aksi').hidden = true;
    $('detail-wa').hidden = true;
    $('statistik').textContent = '';
    showToast('Semua data dihapus.', 'ok');
  }

  // ===== Inisialisasi =====
  function init() {
    const box = $('hari');
    HARI.forEach((h) => {
      const l = document.createElement('label');
      l.className = 'inline';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.id = 'hari-' + h;
      cb.addEventListener('change', () => { readForm(); saveState(); });
      l.appendChild(cb);
      l.appendChild(document.createTextNode(' ' + h));
      box.appendChild(l);
    });

    loadState();
    writeForm();

    document.querySelectorAll('input[name="mode"]').forEach((r) => {
      r.addEventListener('change', () => {
        readForm(); toggleMode(); updateInfo(); saveState();
      });
    });
    document.querySelectorAll('input[name="by"]').forEach((r) => {
      r.addEventListener('change', () => { readForm(); saveState(); });
    });
    ['nama', 'absen'].forEach((id) => $(id).addEventListener('input', updateInfo));
    ['judul', 'nama', 'absen', 'tugas', 'pisah', 'nilai'].forEach((id) => {
      $(id).addEventListener('change', () => { readForm(); saveState(); });
    });

    // Pulihkan judul halaman setelah dialog cetak/PDF ditutup
    window.addEventListener('afterprint', restoreDocTitle);

    // Pasang jeda 4 detik di semua tombol aksi (Acak & Kunci saling mengunci)
    const btnAcak = $('btn-acak');
    const btnKunci = $('btn-kunci');
    withCooldown(btnAcak, COOLDOWN_MS, doShuffle, { linkedButtons: [btnKunci] });
    withCooldown(btnKunci, COOLDOWN_MS, commit, { linkedButtons: [btnAcak] });
    withCooldown($('btn-salin'), COOLDOWN_MS, onCopy);
    withCooldown($('btn-wa'), COOLDOWN_MS, onWhatsApp);
    withCooldown($('btn-pdf'), COOLDOWN_MS, onSavePdf);
    withCooldown($('btn-reset-riwayat'), COOLDOWN_MS, onResetHist, {
      confirm: () => confirm('Reset riwayat mode ' + state.mode + '? Daftar nama tidak dihapus.')
    });
    withCooldown($('btn-hapus'), COOLDOWN_MS, onClearAll, {
      confirm: () => confirm('Hapus semua data (nama, pengaturan, riwayat) dari perangkat ini?')
    });

    // Pop up Buku Panduan (buka/tutup lewat tombol, klik area luar, atau tombol Escape)
    const btnPanduan = $('btn-panduan');
    const modalPanduan = $('modal-panduan');
    const btnClosePanduan = $('btn-close-panduan');
    const btnOkPanduan = $('btn-ok-panduan');

    const openPanduan = () => {
      modalPanduan.hidden = false;
      document.body.classList.add('modal-open');
      btnClosePanduan.focus();
    };

    const closePanduan = () => {
      if (modalPanduan.hidden) return;
      modalPanduan.hidden = true;
      document.body.classList.remove('modal-open');
      btnPanduan.focus();
    };

    btnPanduan.addEventListener('click', openPanduan);
    btnClosePanduan.addEventListener('click', closePanduan);
    btnOkPanduan.addEventListener('click', closePanduan);
    modalPanduan.addEventListener('click', (ev) => {
      if (ev.target === modalPanduan) closePanduan();
    });
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && !modalPanduan.hidden) closePanduan();
    });

    // Tombol Back to Top
    const btnTop = $('btn-top');
    const updateTopBtn = () => { btnTop.hidden = window.scrollY < 160; };
    window.addEventListener('scroll', updateTopBtn, { passive: true });
    updateTopBtn();
    btnTop.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    });
  }

  if (typeof document !== 'undefined' && document.getElementById('btn-acak')) init();
})();