/* Habit Quest – theo dõi thói quen, lưu bằng localStorage */
(() => {
  'use strict';

  const KEY = 'habitQuest.v1';
  const PHOTO_KEY = 'habitQuest.photos.v1';

  /* ---------------- Helpers ---------------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fmtNum = (n) => String(+Number(n).toFixed(2)).replace('.', ',');
  const pct = (r) => (r == null ? '–' : Math.round(r * 100) + '%');
  const signed = (n) => (n > 0 ? '+' + fmtNum(n) : n < 0 ? '−' + fmtNum(-n) : '0');

  const pad = (n) => String(n).padStart(2, '0');
  const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return keyOf(d); };
  const todayKey = () => keyOf(new Date());
  const dowIdx = (k) => (parseKey(k).getDay() + 6) % 7; // 0 = Thứ Hai
  const weekStart = (k) => addDays(k, -dowIdx(k));
  const weekDays = (k) => { const s = weekStart(k); return Array.from({ length: 7 }, (_, i) => addDays(s, i)); };
  const DOW = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  const DOW_FULL = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'];
  const fmtDM = (k) => { const d = parseKey(k); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };
  const fmtDMY = (k) => `${fmtDM(k)}/${parseKey(k).getFullYear()}`;
  const rangeKeys = (start, end) => { const out = []; for (let k = start; k <= end; k = addDays(k, 1)) out.push(k); return out; };

  const TYPE_LABEL = { check: 'Tick', count: 'Đếm', number: 'Số đo', photo: 'Ảnh' };
  const PERIOD_LABEL = { day: 'Mỗi ngày', week: 'Mỗi tuần' };
  const LEVEL_NAMES = ['Đồng', 'Bạc', 'Vàng', 'Kim cương', 'Huyền thoại'];
  const EMOJIS = ['🏋️', '🏃', '🧘', '🧴', '🚿', '🦷', '💧', '🥗', '😴', '📚', '✍️', '⚖️', '📸', '💊', '🚶', '🧹', '💰', '🎯', '🎸', '🌱', '☀️', '📵'];

  /* ---------------- State ---------------- */
  function defaultTasks() {
    const created = todayKey();
    const mk = (o) => ({ id: uid(), unit: '', createdAt: created, ...o });
    return [
      mk({ name: 'Tập gym', emoji: '🏋️', type: 'check', period: 'week',
        levels: [{ name: 'Đồng', target: 2 }, { name: 'Bạc', target: 3 }, { name: 'Vàng', target: 5 }] }),
      mk({ name: 'Skin care', emoji: '🧴', type: 'check', period: 'day', levels: [{ name: 'Đạt', target: 1 }] }),
      mk({ name: 'Tắm', emoji: '🚿', type: 'check', period: 'day', levels: [{ name: 'Đạt', target: 1 }] }),
      mk({ name: 'Uống nước', emoji: '💧', type: 'count', unit: 'cốc', period: 'day',
        levels: [{ name: 'Đủ', target: 6 }, { name: 'Tốt', target: 8 }] }),
      mk({ name: 'Cân nặng', emoji: '⚖️', type: 'number', unit: 'kg', period: 'week', levels: [{ name: 'Đã cân', target: 1 }] }),
      mk({ name: 'Ảnh tiến độ', emoji: '📸', type: 'photo', period: 'week', levels: [{ name: 'Đã chụp', target: 1 }] }),
    ];
  }

  function defaultState() {
    return { version: 2, tasks: defaultTasks(), logs: {}, notes: {}, fines: {}, settings: { streakThreshold: 80, reward: 1, penalty: 5, scoreStart: todayKey() } };
  }

  function normalize(s) {
    const d = defaultState();
    return {
      version: 2,
      tasks: Array.isArray(s.tasks) ? s.tasks.filter((t) => t && t.id && Array.isArray(t.levels) && t.levels.length) : d.tasks,
      logs: s.logs && typeof s.logs === 'object' ? s.logs : {},
      notes: s.notes && typeof s.notes === 'object' ? s.notes : {},
      fines: s.fines && typeof s.fines === 'object' ? s.fines : {},
      settings: { ...d.settings, ...(s.settings || {}) },
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return normalize(JSON.parse(raw));
    } catch (e) { console.warn('Không đọc được dữ liệu', e); }
    return defaultState();
  }
  function loadPhotos() {
    try { return JSON.parse(localStorage.getItem(PHOTO_KEY)) || {}; } catch { return {}; }
  }

  let state = load();
  let photos = loadPhotos();
  let evCache = null; // cache danh sách chấm điểm, xoá mỗi lần lưu

  function save() {
    evCache = null;
    try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
    catch (e) { toast('Không lưu được: bộ nhớ trình duyệt đã đầy', 'error'); return false; }
  }
  function savePhotos() {
    try { localStorage.setItem(PHOTO_KEY, JSON.stringify(photos)); return true; }
    catch (e) { toast('Hết dung lượng lưu ảnh. Hãy xuất dữ liệu rồi xoá bớt ảnh cũ.', 'error'); return false; }
  }

  /* ---------------- Core logic ---------------- */
  const getTask = (id) => state.tasks.find((t) => t.id === id);
  const sortedLevels = (t) => [...t.levels].sort((a, b) => a.target - b.target);
  const exists = (t, k) => (t.createdAt || '0000-00-00') <= (t.period === 'week' ? addDays(weekStart(k), 6) : k);

  function dayValue(t, k) {
    const v = state.logs[k]?.[t.id];
    if (v == null || v === '') return 0;
    return t.type === 'count' ? Number(v) || 0 : 1;
  }
  function progress(t, k) {
    return t.period === 'week' ? weekDays(k).reduce((a, d) => a + dayValue(t, d), 0) : dayValue(t, k);
  }
  function levelInfo(t, k) {
    const p = progress(t, k);
    const levels = sortedLevels(t);
    let reached = 0;
    levels.forEach((l, i) => { if (p >= l.target) reached = i + 1; });
    const first = levels[0]?.target || 1;
    return { p, reached, levels, ratio: Math.min(1, p / first), next: levels[reached] || null, top: levels[levels.length - 1] };
  }
  function unitFor(t) {
    if (t.type === 'count') return t.unit || 'lần';
    if (t.period === 'week') return t.type === 'check' ? 'ngày' : 'lần ghi';
    return 'lần';
  }

  /** Tỉ lệ hoàn thành của các việc hằng ngày trong 1 ngày (null = không có việc nào) */
  function dayRate(k) {
    const ts = state.tasks.filter((t) => t.period === 'day' && exists(t, k));
    if (!ts.length) return null;
    return ts.reduce((a, t) => a + levelInfo(t, k).ratio, 0) / ts.length;
  }
  /** Tỉ lệ hoàn thành của cả tuần: việc ngày (trung bình các ngày đã qua) + việc tuần */
  function weekRate(ws) {
    const today = todayKey();
    const days = weekDays(ws).filter((d) => d <= today);
    const parts = [];
    for (const t of state.tasks) {
      if (t.period === 'day') {
        const ds = days.filter((d) => exists(t, d));
        if (ds.length) parts.push(ds.reduce((a, d) => a + levelInfo(t, d).ratio, 0) / ds.length);
      } else if (exists(t, ws)) {
        parts.push(levelInfo(t, ws).ratio);
      }
    }
    return parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : null;
  }

  /* ---------------- Điểm số ----------------
   * Mỗi việc hằng ngày được chấm mỗi ngày, việc hằng tuần chấm theo tuần:
   * đạt mức đầu tiên → +reward, trượt → −penalty. Kỳ đang diễn ra chỉ được
   * chấm khi đã đạt (chưa đạt thì còn chờ, chưa bị trừ).
   * Lần trượt đã đóng phạt (state.fines) được cộng lại đúng số điểm đã trừ. */
  const REWARD = () => Number(state.settings.reward) || 0;
  const PENALTY = () => Number(state.settings.penalty) || 0;
  const fineKey = (t, k) => `${t.id}|${k}`;

  function scoreEvents() {
    const today = todayKey();
    if (evCache && evCache.today === today) return evCache.list;
    const start = state.settings.scoreStart || today;
    const ws0 = weekStart(today);
    const list = [];
    for (const t of state.tasks) {
      const from = (t.createdAt || start) > start ? t.createdAt : start;
      if (t.period === 'day') {
        for (let k = from; k <= today; k = addDays(k, 1)) {
          if (levelInfo(t, k).reached >= 1) list.push({ t, k, at: k, pass: true });
          else if (k < today) list.push({ t, k, at: k, pass: false, fine: state.fines[fineKey(t, k)] || null });
        }
      } else {
        for (let ws = weekStart(from); ws <= ws0; ws = addDays(ws, 7)) {
          const end = addDays(ws, 6);
          if (levelInfo(t, ws).reached >= 1) list.push({ t, k: ws, at: end, pass: true });
          else if (ws < ws0) list.push({ t, k: ws, at: end, pass: false, fine: state.fines[fineKey(t, ws)] || null });
        }
      }
    }
    list.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
    evCache = { today, list };
    return list;
  }
  const evPoints = (e) => (e.pass ? REWARD() : e.fine ? 0 : -PENALTY());
  function scoreBetween(start, end) {
    return scoreEvents().reduce((a, e) => a + ((!start || e.at >= start) && (!end || e.at <= end) ? evPoints(e) : 0), 0);
  }
  const totalScore = () => scoreBetween(null, null);
  const unpaidFines = () => scoreEvents().filter((e) => !e.pass && !e.fine);

  /** 'pass' | 'fail' | 'paid' | 'pending' | null (ngoài thời gian tính điểm) cho kỳ chứa ngày k */
  function scoreStatus(t, k) {
    const today = todayKey();
    const p = t.period === 'week' ? weekStart(k) : k;
    const end = t.period === 'week' ? addDays(p, 6) : p;
    if (end < (state.settings.scoreStart || today) || !exists(t, k)) return null;
    if (levelInfo(t, p).reached >= 1) return 'pass';
    const over = t.period === 'week' ? p < weekStart(today) : p < today;
    if (!over) return 'pending';
    return state.fines[fineKey(t, p)] ? 'paid' : 'fail';
  }

  const threshold = () => (Number(state.settings.streakThreshold) || 80) / 100;
  const dayOk = (k) => { const r = dayRate(k); return r != null && r >= threshold() - 1e-9; };

  function overallStreak() {
    let k = todayKey();
    if (!dayOk(k)) k = addDays(k, -1);
    let n = 0;
    while (dayOk(k) && n < 5000) { n++; k = addDays(k, -1); }
    return n;
  }
  function bestStreak() {
    const starts = [...Object.keys(state.logs), ...state.tasks.map((t) => t.createdAt)].filter(Boolean).sort();
    if (!starts.length) return 0;
    let best = 0, cur = 0;
    for (let k = starts[0], end = todayKey(); k <= end; k = addDays(k, 1)) {
      if (dayOk(k)) { cur++; best = Math.max(best, cur); } else cur = 0;
    }
    return best;
  }
  function taskStreak(t) {
    const step = t.period === 'week' ? 7 : 1;
    let k = t.period === 'week' ? weekStart(todayKey()) : todayKey();
    const ok = (x) => exists(t, x) && levelInfo(t, x).reached >= 1;
    if (!ok(k)) k = addDays(k, -step);
    let n = 0;
    while (ok(k) && n < 5000) { n++; k = addDays(k, -step); }
    return n;
  }

  function lastValueBefore(t, k) {
    const ds = Object.keys(state.logs).filter((d) => d < k && state.logs[d]?.[t.id] != null).sort();
    return ds.length ? state.logs[ds[ds.length - 1]][t.id] : null;
  }

  /* ---------------- Mutations ---------------- */
  function mutate(fn) {
    const s0 = totalScore();
    fn();
    if (!save()) { state = load(); evCache = null; renderAll(); return false; }
    const s1 = totalScore();
    if (s1 !== s0) toast(`${signed(s1 - s0)} điểm`, s1 > s0 ? 'xp' : 'error');
    renderHeader();
    return true;
  }

  function setLog(k, id, val) {
    if (val == null || val === '') {
      if (state.logs[k]) {
        delete state.logs[k][id];
        if (!Object.keys(state.logs[k]).length) delete state.logs[k];
      }
      return;
    }
    (state.logs[k] ||= {})[id] = val;
    const t = getTask(id);
    if (t && t.createdAt > k) t.createdAt = k; // ghi bù cho ngày trước khi tạo nhiệm vụ
  }

  function removePhoto(pid) {
    if (pid && photos[pid]) { delete photos[pid]; savePhotos(); }
  }

  async function compressImage(file, max = 720, q = 0.72) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * s);
      c.height = Math.round(img.naturalHeight * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', q);
    } finally { URL.revokeObjectURL(url); }
  }

  /* ---------------- Toast & tooltip ---------------- */
  function toast(msg, kind = '') {
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = msg;
    $('#toasts').appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, 2200);
  }

  const tip = $('#tip');
  function showTip(html, x, y) {
    tip.innerHTML = html;
    tip.hidden = false;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = clamp(x, w / 2 + 8, innerWidth - w / 2 - 8) + 'px';
    tip.style.top = Math.max(y, h + 18) + 'px';
  }
  const hideTip = () => { tip.hidden = true; $$('.chart .active').forEach((e) => e.classList.remove('active')); };

  /* ---------------- Header ---------------- */
  function renderHeader() {
    const total = totalScore();
    const today = todayKey();
    const unpaid = unpaidFines().length;
    const s = overallStreak();
    $('#topbar').innerHTML = `
      <div class="topbar-inner">
        <button class="score-badge ${total < 0 ? 'neg' : ''}" data-go="score" aria-label="Tổng điểm ${total}, xem chi tiết"><small>ĐIỂM</small><b>${signed(total)}</b></button>
        <div class="rank-meta">
          <div class="rank-name">Hôm nay ${signed(scoreBetween(today, today))} điểm</div>
          <div class="rank-xp">${unpaid
            ? `<button class="link-btn" data-go="score">⚠️ ${unpaid} lần trượt chưa đóng phạt (${signed(-unpaid * PENALTY())})</button>`
            : 'Không có khoản phạt nào đang chờ'}</div>
        </div>
        <div class="streak-pill" title="Chuỗi ngày đạt ≥ ${state.settings.streakThreshold}% việc hằng ngày">🔥 ${s}<span>ngày</span></div>
      </div>`;
  }

  /* ---------------- Today tab ---------------- */
  let viewDate = todayKey();
  const CHECK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  function taskCard(t, k) {
    const li = levelInfo(t, k);
    const raw = state.logs[k]?.[t.id];
    const done = li.reached >= 1;
    const top = li.top?.target || 1;
    const u = unitFor(t);
    const fill = Math.min(100, (li.p / top) * 100);
    const ticks = li.levels.slice(0, -1).map((l) => `<s style="left:${(l.target / top) * 100}%" title="${esc(l.name)}: ${l.target}"></s>`).join('');
    const badge = li.reached && li.levels.length > 1 ? `<span class="lv lv${Math.min(li.reached, 5)}">${esc(li.levels[li.reached - 1].name)}</span>` : '';
    const st = scoreStatus(t, k);
    const pts = st === 'pass' ? `<span class="pts plus">${signed(REWARD())}</span>`
      : st === 'fail' ? `<span class="pts minus">${signed(-PENALTY())}</span>`
      : st === 'paid' ? '<span class="pts paid">Đã phạt</span>' : '';
    const streak = taskStreak(t);

    let meta;
    if (t.period === 'week') meta = li.levels.length === 1 && li.p >= top ? `Tuần này: <b class="num">${fmtNum(li.p)}</b> ${esc(u)} ✓` : `Tuần này: <b class="num">${fmtNum(li.p)}/${top}</b> ${esc(u)}`;
    else if (t.type === 'count') meta = `<b class="num">${fmtNum(li.p)}/${top}</b> ${esc(u)}`;
    else meta = done ? 'Đã xong' : 'Chưa làm';
    if (li.next && (li.reached > 0 || t.period === 'week' || t.type === 'count')) meta += ` · còn ${fmtNum(li.next.target - li.p)} → ${esc(li.next.name)}`;
    else if (!li.next && li.levels.length > 1) meta += ' · mức cao nhất!';
    if (t.type === 'number') {
      const last = lastValueBefore(t, k);
      if (last != null) meta += ` · lần trước ${fmtNum(last)} ${esc(t.unit)}`;
    }

    const dots = t.period === 'week'
      ? `<div class="week-dots" aria-hidden="true">${weekDays(k).map((d, i) => `<span class="${dayValue(t, d) > 0 ? 'on' : ''} ${d === k ? 'cur' : ''}">${DOW[i]}</span>`).join('')}</div>`
      : '';
    const showTrack = li.levels.length > 1 || top > 1;

    const body = `
      <span class="task-emoji" aria-hidden="true">${esc(t.emoji || '⭐')}</span>
      <span class="task-body">
        <span class="task-name"><span class="nm">${esc(t.name)}</span>${badge}${pts}${streak >= 2 ? `<span class="task-streak">🔥${streak}</span>` : ''}</span>
        <span class="task-meta" style="display:block">${meta}</span>
        ${showTrack ? `<span class="lvtrack" style="display:block"><i style="width:${fill}%"></i>${ticks}</span>` : ''}
        ${dots}
      </span>`;

    if (t.type === 'check') {
      const on = raw != null;
      return `<button class="task ${done ? 'done' : ''}" data-act="toggle" data-id="${t.id}" aria-pressed="${on}" aria-label="${esc(t.name)}: ${on ? 'đã làm' : 'chưa làm'}">
        ${body}<span class="check ${on ? 'on' : ''}">${CHECK_SVG}</span></button>`;
    }
    let ctl = '';
    if (t.type === 'count') {
      const v = dayValue(t, k);
      ctl = `<div class="stepper">
          <button data-act="dec" data-id="${t.id}" aria-label="Giảm ${esc(t.name)}" ${v <= 0 ? 'disabled' : ''}>−</button>
          <button class="count-val" data-act="setcount" data-id="${t.id}" aria-label="Nhập số ${esc(t.name)}">${fmtNum(v)}</button>
          <button data-act="inc" data-id="${t.id}" aria-label="Tăng ${esc(t.name)}">+</button>
        </div>`;
    } else if (t.type === 'number') {
      ctl = `<label class="numfield"><input type="number" inputmode="decimal" step="any" data-act="num" data-id="${t.id}"
          value="${raw ?? ''}" placeholder="–" aria-label="${esc(t.name)} (${esc(t.unit)})"><span>${esc(t.unit)}</span></label>`;
    } else if (t.type === 'photo') {
      ctl = raw && photos[raw]
        ? `<div class="photo-ctl"><button class="thumb" data-act="viewphoto" data-id="${t.id}" aria-label="Xem ảnh"><img src="${photos[raw]}" alt=""></button>
           <button class="icon-btn" data-act="delphoto" data-id="${t.id}" aria-label="Xoá ảnh">✕</button></div>`
        : `<label class="addphoto">＋ Ảnh<input type="file" accept="image/*" data-act="photo" data-id="${t.id}" hidden></label>`;
    }
    return `<div class="task ${done ? 'done' : ''}">${body}${ctl}</div>`;
  }

  function renderToday() {
    const k = viewDate, today = todayKey();
    const focus = document.activeElement?.dataset?.act ? { act: document.activeElement.dataset.act, id: document.activeElement.dataset.id } : null;
    const daily = state.tasks.filter((t) => t.period === 'day');
    const weekly = state.tasks.filter((t) => t.period === 'week');
    const ws = weekStart(k);
    const dLive = daily.filter((t) => exists(t, k));
    const wLive = weekly.filter((t) => exists(t, ws));
    const dDone = dLive.filter((t) => levelInfo(t, k).reached >= 1).length;
    const wDone = wLive.filter((t) => levelInfo(t, ws).reached >= 1).length;
    const dr = dayRate(k), wr = weekRate(ws);
    const C = 2 * Math.PI * 33;
    const title = k === today ? 'Hôm nay' : k === addDays(today, -1) ? 'Hôm qua' : DOW_FULL[dowIdx(k)];

    let html = `
      <div class="card">
        <div class="datebar">
          <button class="icon-btn" data-act="prev" aria-label="Ngày trước">‹</button>
          <div class="date-label" data-act="opendate">
            <b>${title}</b><small>${k === today || k === addDays(today, -1) ? DOW_FULL[dowIdx(k)] + ', ' : ''}${fmtDMY(k)}</small>
            <input type="date" id="datePick" value="${k}" max="${today}" aria-label="Chọn ngày">
          </div>
          <button class="icon-btn" data-act="next" aria-label="Ngày sau" ${k >= today ? 'disabled' : ''}>›</button>
        </div>
        ${k !== today ? '<button class="btn small ghost back-today" data-act="today">↩ Về hôm nay</button>' : ''}
        <div class="summary">
          <div class="ring" role="img" aria-label="Hoàn thành ${pct(dr)} việc hằng ngày">
            <svg viewBox="0 0 78 78"><circle class="track" cx="39" cy="39" r="33" fill="none" stroke-width="8"/>
              <circle class="val" cx="39" cy="39" r="33" fill="none" stroke-width="8" stroke-linecap="round"
                stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - (dr || 0))}" ${dr ? '' : 'opacity="0"'}/></svg>
            <div class="ring-label">${pct(dr)}</div>
          </div>
          <div class="summary-lines">
            <div class="row"><span>Việc hằng ngày</span><b>${dDone}/${dLive.length}</b></div>
            <div class="row"><span>Mục tiêu tuần</span><b>${wDone}/${wLive.length}</b></div>
            <div class="row"><span>Điểm ${k === today ? 'hôm nay' : 'ngày này'}</span><b>${signed(scoreBetween(k, k))}</b></div>
            <div class="row"><span>Tiến độ tuần</span><b>${pct(wr)}</b></div>
            <div class="mini-bar"><i style="width:${(wr || 0) * 100}%"></i></div>
          </div>
        </div>
      </div>`;

    const unpaid = unpaidFines();
    if (unpaid.length) {
      html += `<button class="banner" data-act="goscore">⚠️ <span><b>${unpaid.length} lần trượt chưa đóng phạt</b> (${signed(-unpaid.length * PENALTY())} điểm). Bấm để ghi nhận đóng phạt và lấy lại điểm.</span></button>`;
    }
    const pendingToday = k === today ? state.tasks.filter((t) => t.period === 'day' && scoreStatus(t, k) === 'pending').length : 0;
    if (pendingToday) html += `<p class="footnote">Còn ${pendingToday} việc hôm nay chưa xong: mỗi việc bỏ lỡ sẽ bị ${signed(-PENALTY())} điểm khi qua ngày.</p>`;

    if (!state.tasks.length) {
      html += `<div class="card empty" style="margin-top:12px"><b>Chưa có nhiệm vụ nào</b>Tạo nhiệm vụ đầu tiên để bắt đầu.<br><br>
        <button class="btn primary" data-act="newtask">＋ Thêm nhiệm vụ</button></div>`;
    }
    if (daily.length) {
      html += `<div class="section-title"><h2>Hằng ngày</h2><span class="small muted">${dDone}/${dLive.length} xong</span></div>
        <div class="stack">${daily.map((t) => taskCard(t, k)).join('')}</div>`;
    }
    if (weekly.length) {
      html += `<div class="section-title"><h2>Hằng tuần</h2><span class="small muted">${fmtDM(ws)} – ${fmtDM(addDays(ws, 6))}</span></div>
        <div class="stack">${weekly.map((t) => taskCard(t, k)).join('')}</div>`;
    }
    html += `<div class="section-title"><h2>Ghi chú ${k === today ? 'hôm nay' : 'ngày ' + fmtDM(k)}</h2></div>
      <textarea class="note-area" id="noteArea" placeholder="Hôm nay thế nào? Cảm nhận, bữa ăn, điều muốn nhớ…">${esc(state.notes[k] || '')}</textarea>`;

    $('#tab-today').innerHTML = html;
    if (focus) $(`#tab-today [data-act="${focus.act}"][data-id="${focus.id}"]`)?.focus({ preventScroll: true });
  }

  /* ---------------- Quests tab ---------------- */
  function renderQuests() {
    let html = `
      <div class="section-title" style="margin-top:6px"><h2>Nhiệm vụ của bạn</h2>
        <button class="btn primary small" data-act="newtask">＋ Thêm</button></div>`;
    if (!state.tasks.length) html += '<div class="card empty"><b>Danh sách trống</b>Bấm “Thêm” để tạo nhiệm vụ.</div>';
    html += '<div class="stack">';
    state.tasks.forEach((t, i) => {
      const levels = sortedLevels(t);
      html += `
        <div class="card quest-row">
          <span class="task-emoji" aria-hidden="true">${esc(t.emoji || '⭐')}</span>
          <div style="min-width:0">
            <div class="task-name"><span class="nm">${esc(t.name)}</span></div>
            <div class="task-meta">${TYPE_LABEL[t.type]} · ${PERIOD_LABEL[t.period]}</div>
            <div class="quest-levels">${levels.map((l, j) => `<span class="lv lv${Math.min(j + 1, 5)}">${esc(l.name)} · ${fmtNum(l.target)} ${esc(unitFor(t))}</span>`).join('')}</div>
          </div>
          <div class="quest-actions">
            <button class="icon-btn" data-act="up" data-id="${t.id}" aria-label="Chuyển lên" ${i === 0 ? 'disabled' : ''}>↑</button>
            <button class="icon-btn" data-act="down" data-id="${t.id}" aria-label="Chuyển xuống" ${i === state.tasks.length - 1 ? 'disabled' : ''}>↓</button>
            <button class="icon-btn" data-act="edit" data-id="${t.id}" aria-label="Sửa ${esc(t.name)}">✎</button>
          </div>
        </div>`;
    });
    html += '</div>';
    html += `<p class="footnote">Đạt mức đầu tiên trong ngày (việc tuần: trong tuần) được ${signed(REWARD())} điểm, trượt bị ${signed(-PENALTY())} điểm. Các mức cao hơn (ví dụ Bạc, Vàng) là huy hiệu để phấn đấu thêm.</p>`;
    $('#tab-quests').innerHTML = html;
  }

  /* ---------------- Task dialog ---------------- */
  const dlg = $('#taskDlg');
  const form = $('#taskForm');
  const F = (n) => form.elements.namedItem(n);
  let editingId = null;

  $('#emojiPicks').innerHTML = EMOJIS.map((e) => `<button type="button" data-emoji="${e}" aria-label="Chọn ${e}">${e}</button>`).join('');

  function levelRowHTML(l, i, n) {
    return `<div class="lvrow">
      <span class="lv lv${Math.min(i + 1, 5)}">${i + 1}</span>
      <input name="lvName" value="${esc(l.name)}" placeholder="Tên mức" aria-label="Tên mức ${i + 1}" autocomplete="off">
      <span class="input-prefix" data-prefix="≥"><input name="lvTarget" type="number" inputmode="decimal" min="0" step="any" value="${l.target}" aria-label="Yêu cầu mức ${i + 1}"></span>
      <button type="button" class="icon-btn" data-rm="${i}" aria-label="Xoá mức ${i + 1}" ${n <= 1 ? 'disabled' : ''}>✕</button>
    </div>`;
  }
  function readLevelRows() {
    return $$('.lvrow', form).map((r) => ({ name: $('[name=lvName]', r).value.trim(), target: $('[name=lvTarget]', r).value }));
  }
  function renderLevelRows(levels) {
    $('#levelRows').innerHTML = levels.map((l, i) => levelRowHTML(l, i, levels.length)).join('');
  }
  function updateFormUI() {
    const type = F('type').value, period = F('period').value;
    $('.unit-field', form).hidden = !(type === 'count' || type === 'number');
    const hints = {
      'check-day': 'Tick 1 lần mỗi ngày → mức thường là 1.',
      'check-week': 'Đếm số ngày có tick trong tuần. Ví dụ: Đồng ≥2 · Bạc ≥3 · Vàng ≥5.',
      'count-day': 'Tổng số đếm trong ngày. Ví dụ uống nước: Đủ ≥6 · Tốt ≥8 cốc.',
      'count-week': 'Tổng số đếm của cả tuần. Ví dụ đọc sách: ≥3 · ≥5 · ≥7 chương.',
      'number-day': 'Đạt khi đã ghi số đo trong ngày (mức = 1).',
      'number-week': 'Số ngày có ghi số đo trong tuần. Ví dụ cân nặng: ≥1 lần/tuần.',
      'photo-day': 'Đạt khi đã thêm ảnh trong ngày (mức = 1).',
      'photo-week': 'Số ngày có ảnh trong tuần. Ví dụ ảnh tiến độ: ≥1 lần/tuần.',
    };
    $('#levelHint').textContent = hints[`${type}-${period}`];
  }

  function openTaskDlg(id) {
    editingId = id || null;
    const t = id ? getTask(id) : { name: '', emoji: '⭐', type: 'check', period: 'day', unit: '', levels: [{ name: 'Đạt', target: 1 }] };
    F('name').value = t.name;
    F('emoji').value = t.emoji || '';
    F('unit').value = t.unit || '';
    F('type').value = t.type;
    F('period').value = t.period;
    renderLevelRows(sortedLevels(t));
    $('#taskDlgTitle').textContent = id ? 'Sửa nhiệm vụ' : 'Thêm nhiệm vụ';
    $('#deleteTask').hidden = !id;
    $('#taskError').textContent = '';
    updateFormUI();
    dlg.showModal();
    if (!id) setTimeout(() => F('name').focus(), 50);
  }

  form.addEventListener('change', (e) => { if (e.target.name === 'type' || e.target.name === 'period') updateFormUI(); });
  form.addEventListener('click', (e) => {
    const em = e.target.closest('[data-emoji]');
    if (em) { F('emoji').value = em.dataset.emoji; return; }
    const rm = e.target.closest('[data-rm]');
    if (rm) {
      const rows = readLevelRows();
      rows.splice(Number(rm.dataset.rm), 1);
      renderLevelRows(rows);
    }
  });
  $('#addLevel').addEventListener('click', () => {
    const rows = readLevelRows();
    const last = rows[rows.length - 1];
    const lastT = Number(last?.target) || 0;
    rows.push({ name: LEVEL_NAMES[rows.length] || `Mức ${rows.length + 1}`, target: lastT + 1 });
    if (rows.length === 2 && /^(Đạt|Mức 1)?$/.test(rows[0].name)) rows[0].name = LEVEL_NAMES[0];
    renderLevelRows(rows);
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const err = (m) => { $('#taskError').textContent = m; };
    const name = F('name').value.trim();
    if (!name) return err('Hãy nhập tên nhiệm vụ.');
    const rows = readLevelRows().map((r, i) => ({ name: r.name || `Mức ${i + 1}`, target: Number(String(r.target).replace(',', '.')) }));
    if (!rows.length) return err('Cần ít nhất 1 mức yêu cầu.');
    if (rows.some((r) => !(r.target > 0))) return err('Yêu cầu của mỗi mức phải là số lớn hơn 0.');
    rows.sort((a, b) => a.target - b.target);
    if (rows.some((r, i) => i && r.target === rows[i - 1].target)) return err('Các mức phải có yêu cầu khác nhau.');
    const type = F('type').value;
    const data = {
      name,
      emoji: F('emoji').value.trim() || '⭐',
      type,
      period: F('period').value,
      unit: type === 'count' || type === 'number' ? F('unit').value.trim() : '',
      levels: rows,
    };

    if (editingId) {
      const t = getTask(editingId);
      const hasLogs = Object.values(state.logs).some((d) => d[editingId] != null);
      if (t.type !== type && hasLogs && !confirm('Đổi cách ghi nhận sẽ xoá dữ liệu cũ của nhiệm vụ này. Tiếp tục?')) return;
      mutate(() => {
        if (t.type !== type) {
          for (const k of Object.keys(state.logs)) {
            if (t.type === 'photo') removePhoto(state.logs[k][editingId]);
            setLog(k, editingId, null);
          }
        }
        Object.assign(t, data);
      });
    } else {
      mutate(() => state.tasks.push({ id: uid(), createdAt: todayKey(), ...data }));
    }
    dlg.close();
    renderAll();
  });

  $('#deleteTask').addEventListener('click', () => {
    const t = getTask(editingId);
    if (!t || !confirm(`Xoá nhiệm vụ “${t.name}”?\nToàn bộ dữ liệu và điểm của nhiệm vụ này sẽ mất.`)) return;
    for (const k of Object.keys(state.logs)) {
      if (t.type === 'photo') removePhoto(state.logs[k][t.id]);
      setLog(k, t.id, null);
    }
    state.tasks = state.tasks.filter((x) => x.id !== t.id);
    save();
    dlg.close();
    renderAll();
    toast('Đã xoá nhiệm vụ');
  });

  for (const d of [dlg, $('#photoDlg'), $('#fineDlg')]) {
    d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  }

  function openPhoto(pid, caption) {
    if (!photos[pid]) return;
    $('#photoImg').src = photos[pid];
    $('#photoCap').textContent = caption;
    $('#photoDlg').showModal();
  }

  /* ---------------- Charts ---------------- */
  function barPath(x, y, w, h, r) {
    if (h <= 0) return '';
    r = Math.min(r, w / 2, h);
    return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  }

  /** items: [{label, value 0..1|null, tip}] */
  function barChartSVG(items, W, thr) {
    const H = 180, m = { l: 34, r: 4, t: 12, b: 22 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const n = items.length, band = iw / n;
    const bw = clamp(band * (n > 14 ? 0.78 : 0.62), 2, 30);
    const y = (v) => m.t + ih * (1 - v);
    const step = n <= 8 ? 1 : n <= 14 ? 2 : Math.ceil(n / 6);
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Biểu đồ cột tỉ lệ hoàn thành">`;
    for (const g of [0, 0.5, 1]) {
      s += `<line class="${g ? 'grid' : 'base'}" x1="${m.l}" x2="${W - m.r}" y1="${y(g)}" y2="${y(g)}"/>`;
      s += `<text x="${m.l - 6}" y="${y(g) + 4}" text-anchor="end">${g * 100}%</text>`;
    }
    items.forEach((it, i) => {
      const cx = m.l + band * i + band / 2;
      s += `<rect class="hit" x="${m.l + band * i}" y="${m.t}" width="${band}" height="${ih}" data-tip="${esc(it.tip)}"/>`;
      if (it.value != null && it.value > 0) s += `<path class="bar" d="${barPath(cx - bw / 2, y(it.value), bw, ih * it.value, 4)}"/>`;
      else s += '<path class="bar"/>';
      if ((n - 1 - i) % step === 0) {
        s += `<text x="${cx}" y="${H - 6}" text-anchor="middle">${esc(it.label)}</text>`;
      }
    });
    if (thr != null) {
      s += `<line class="thr" x1="${m.l}" x2="${W - m.r}" y1="${y(thr)}" y2="${y(thr)}"/>`;
    }
    return s + '</svg>';
  }

  const lineCharts = new Map();
  function lineChartSVG(id, pts, start, end, W, unit) {
    const H = 170, m = { l: 40, r: 44, t: 14, b: 22 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const span = Math.max(1, (parseKey(end) - parseKey(start)) / 86400000);
    const vals = pts.map((p) => p.v);
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (lo === hi) { lo -= 1; hi += 1; }
    const padv = (hi - lo) * 0.15; lo -= padv; hi += padv;
    const x = (k) => m.l + iw * (((parseKey(k) - parseKey(start)) / 86400000) / span);
    const y = (v) => m.t + ih * (1 - (v - lo) / (hi - lo));
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Biểu đồ đường">`;
    [lo + padv, (lo + hi) / 2, hi - padv].forEach((g, i) => {
      s += `<line class="${i ? 'grid' : 'grid'}" x1="${m.l}" x2="${W - m.r}" y1="${y(g)}" y2="${y(g)}"/>`;
      s += `<text x="${m.l - 6}" y="${y(g) + 4}" text-anchor="end">${fmtNum(+g.toFixed(1))}</text>`;
    });
    s += `<line class="base" x1="${m.l}" x2="${W - m.r}" y1="${m.t + ih}" y2="${m.t + ih}"/>`;
    s += `<text x="${m.l}" y="${H - 6}">${fmtDM(start)}</text><text x="${W - m.r}" y="${H - 6}" text-anchor="end">${fmtDM(end)}</text>`;
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.k).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
    if (pts.length > 1) s += `<path class="line" d="${d}"/>`;
    if (pts.length <= 40) pts.forEach((p) => { s += `<circle class="dot" cx="${x(p.k)}" cy="${y(p.v)}" r="4"/>`; });
    const lp = pts[pts.length - 1];
    s += `<text class="endlabel" x="${x(lp.k) + 8}" y="${y(lp.v) + 4}">${fmtNum(lp.v)}</text>`;
    s += `<g class="xh" visibility="hidden"><line class="xhair" y1="${m.t}" y2="${m.t + ih}"/><circle class="dot" r="5"/></g>`;
    s += `<rect class="hit line-overlay" data-chart="${id}" x="${m.l}" y="${m.t}" width="${iw}" height="${ih}"/>`;
    lineCharts.set(id, { pts: pts.map((p) => ({ ...p, x: x(p.k), y: y(p.v) })), unit, W });
    return s + '</svg>';
  }

  function onLinePointer(e) {
    const ov = e.target.closest('.line-overlay');
    if (!ov) return;
    const c = lineCharts.get(ov.dataset.chart);
    if (!c) return;
    const svg = ov.ownerSVGElement;
    const box = svg.getBoundingClientRect();
    const sx = ((e.clientX - box.left) / box.width) * c.W;
    let best = c.pts[0];
    for (const p of c.pts) if (Math.abs(p.x - sx) < Math.abs(best.x - sx)) best = p;
    const g = $('.xh', svg);
    g.setAttribute('visibility', 'visible');
    $('line', g).setAttribute('x1', best.x); $('line', g).setAttribute('x2', best.x);
    $('circle', g).setAttribute('cx', best.x); $('circle', g).setAttribute('cy', best.y);
    const scale = box.width / c.W;
    showTip(`${DOW[dowIdx(best.k)]} ${fmtDMY(best.k)}<br><b>${fmtNum(best.v)} ${esc(c.unit)}</b>`, box.left + best.x * scale, box.top + best.y * scale);
  }

  /* ---------------- Stats tab ---------------- */
  let statRange = '7';

  function renderStats() {
    const today = todayKey();
    const W = Math.max(280, ($('#tab-stats').clientWidth || 340) - 28);
    const thr = threshold();
    const nDays = statRange === '7' ? 7 : statRange === '30' ? 30 : 84;
    const start = statRange === 'w12' ? addDays(weekStart(today), -77) : addDays(today, -(nDays - 1));
    const days = rangeKeys(start, today);
    lineCharts.clear();

    // Ngày hôm nay chỉ được tính khi đã đạt chuẩn (để không kéo tỉ lệ xuống khi ngày chưa kết thúc)
    const counted = days.map((k) => ({ k, r: dayRate(k) })).filter((d) => d.r != null && (d.k < today || d.r >= thr));
    const avg = counted.length ? counted.reduce((a, d) => a + d.r, 0) / counted.length : null;
    const okDays = counted.filter((d) => d.r >= thr - 1e-9).length;
    const rangeName = statRange === '7' ? '7 ngày' : statRange === '30' ? '30 ngày' : '12 tuần';

    let html = `
      <div class="chips" role="group" aria-label="Khoảng thời gian" style="margin:6px 0 12px">
        ${[['7', '7 ngày'], ['30', '30 ngày'], ['w12', '12 tuần']].map(([v, l]) => `<button class="chip" data-act="range" data-v="${v}" aria-pressed="${statRange === v}">${l}</button>`).join('')}
      </div>
      <div class="tiles">
        <div class="card tile"><div class="k">Hoàn thành TB</div><div class="v">${pct(avg)}</div><div class="s">việc hằng ngày · ${rangeName}</div></div>
        <div class="card tile"><div class="k">Ngày đạt chuẩn</div><div class="v num">${okDays}<small class="muted" style="font-size:15px">/${counted.length}</small></div><div class="s">≥ ${state.settings.streakThreshold}% việc hằng ngày</div></div>
        <div class="card tile"><div class="k">Chuỗi hiện tại</div><div class="v">🔥 ${overallStreak()}</div><div class="s">Kỷ lục: ${bestStreak()} ngày</div></div>
        <div class="card tile"><div class="k">Điểm trong kỳ</div><div class="v num">${signed(scoreBetween(start, null))}</div><div class="s">Tổng: ${signed(totalScore())} điểm</div></div>
      </div>`;

    // Bar chart
    let items, chartTitle, chartSub;
    if (statRange === 'w12') {
      const ws0 = weekStart(today);
      items = Array.from({ length: 12 }, (_, i) => {
        const ws = addDays(ws0, -7 * (11 - i));
        const r = weekRate(ws);
        return { label: fmtDM(ws), value: r, tip: `Tuần ${fmtDM(ws)} – ${fmtDM(addDays(ws, 6))}${ws === ws0 ? ' (đang diễn ra)' : ''}<br><b>${r == null ? 'Chưa có nhiệm vụ' : pct(r)}</b>` };
      });
      chartTitle = 'Mức hoàn thành theo tuần';
      chartSub = 'Gồm cả việc hằng ngày và mục tiêu tuần (đạt mức đầu tiên = 100%).';
    } else {
      items = days.map((k) => {
        const r = dayRate(k);
        return { label: nDays === 7 ? DOW[dowIdx(k)] : fmtDM(k), value: r, tip: `${DOW_FULL[dowIdx(k)]} ${fmtDM(k)}<br><b>${r == null ? 'Chưa có nhiệm vụ' : pct(r)}</b>${r != null && r >= thr - 1e-9 ? ' ✓ đạt chuẩn' : ''}` };
      });
      chartTitle = 'Mức hoàn thành theo ngày';
      chartSub = `Việc hằng ngày · nét đứt = ngưỡng đạt chuẩn ${state.settings.streakThreshold}%`;
    }
    html += `
      <div class="card chart-card" style="margin-top:12px">
        <h3>${chartTitle}</h3><div class="sub">${chartSub}</div>
        <div class="chart">${barChartSVG(items, W, statRange === 'w12' ? null : thr)}</div>
        <details class="table-view"><summary>Xem dạng bảng</summary><div class="table-scroll"><table>
          <thead><tr><th>${statRange === 'w12' ? 'Tuần' : 'Ngày'}</th><th>Hoàn thành</th></tr></thead>
          <tbody>${items.slice().reverse().map((it) => `<tr><td>${esc(it.label)}</td><td>${pct(it.value)}</td></tr>`).join('')}</tbody>
        </table></div></details>
      </div>`;

    // Heatmap
    const avail = W - 30;
    const cell = clamp(Math.floor((avail + 3) / 18) - 3, 10, 18);
    const weeks = clamp(Math.floor((avail + 3) / (cell + 3)), 8, 26);
    const hStart = addDays(weekStart(today), -7 * (weeks - 1));
    let cells = '';
    for (let w = 0; w < weeks; w++) {
      for (let d = 0; d < 7; d++) {
        const k = addDays(hStart, w * 7 + d);
        if (k > today) { cells += '<i class="x"></i>'; continue; }
        const r = dayRate(k);
        let cls = r == null ? 'f' : r <= 0 ? '' : r < 0.25 ? 'l1' : r < 0.5 ? 'l2' : r < 0.75 ? 'l3' : r < 1 ? 'l4' : 'l5';
        if (k === today) cls += ' today';
        cells += `<i class="${cls}" data-tip="${esc(`${DOW_FULL[dowIdx(k)]} ${fmtDMY(k)}<br><b>${r == null ? 'Chưa có nhiệm vụ' : pct(r)}</b>`)}"></i>`;
      }
    }
    html += `
      <div class="card chart-card" style="margin-top:12px">
        <h3>Lịch hoàn thành</h3><div class="sub">${weeks} tuần gần nhất · việc hằng ngày</div>
        <div class="heat-wrap chart" style="--cell:${cell}px">
          <div class="heat-days">${DOW.map((x, i) => `<span>${i % 2 === 0 ? x : ''}</span>`).join('')}</div>
          <div class="heat">${cells}</div>
        </div>
        <div class="heat-legend">0%<i style="background:var(--h0)"></i><i style="background:var(--h1)"></i><i style="background:var(--h2)"></i><i style="background:var(--h3)"></i><i style="background:var(--h4)"></i><i style="background:var(--h5)"></i>100%</div>
      </div>`;

    // Per task
    const ws0 = weekStart(today);
    let rows = '';
    for (const t of state.tasks) {
      let periods;
      if (t.period === 'day') periods = days.filter((k) => exists(t, k) && (k < today || levelInfo(t, k).reached >= 1));
      else periods = [...new Set(days.map(weekStart))].filter((ws) => exists(t, ws) && (ws < ws0 || levelInfo(t, ws).reached >= 1));
      const infos = periods.map((p) => levelInfo(t, p));
      const done = infos.filter((i) => i.reached >= 1).length;
      const rate = periods.length ? done / periods.length : null;
      const levels = sortedLevels(t);
      const counts = levels.map((_, i) => infos.filter((x) => x.reached === i + 1).length);
      const chips = levels.length > 1
        ? levels.map((l, i) => (counts[i] ? `<span><span class="lv lv${Math.min(i + 1, 5)}">${esc(l.name)}</span> ×${counts[i]}</span>` : '')).join('')
        : '';
      const unitP = t.period === 'week' ? 'tuần' : 'ngày';
      let extra = '';
      if (t.type === 'count' && infos.length) extra = `<span>TB ${fmtNum(infos.reduce((a, i) => a + i.p, 0) / infos.length)} ${esc(t.unit || 'lần')}/${unitP}</span>`;
      const st = taskStreak(t);
      rows += `
        <div class="trow">
          <div class="name">${esc(t.emoji || '⭐')} ${esc(t.name)}</div>
          <div class="pct">${pct(rate)}</div>
          <div class="meter" role="img" aria-label="${pct(rate)}"><i style="width:${(rate || 0) * 100}%"></i></div>
          <div class="detail"><span>${done}/${periods.length} ${unitP} đạt</span>${extra}${chips}${st ? `<span>🔥 ${st} ${unitP} liên tiếp</span>` : ''}</div>
        </div>`;
    }
    html += `
      <div class="section-title"><h2>Theo nhiệm vụ</h2><span class="small muted">${rangeName}</span></div>
      <div class="card">${rows || '<div class="empty">Chưa có nhiệm vụ.</div>'}</div>
      <p class="footnote">Ngày/tuần đang diễn ra chỉ được tính khi đã đạt, để tỉ lệ không bị kéo xuống khi bạn chưa làm xong.</p>`;

    // Number charts
    for (const t of state.tasks.filter((x) => x.type === 'number')) {
      const pts = days.filter((k) => state.logs[k]?.[t.id] != null).map((k) => ({ k, v: Number(state.logs[k][t.id]) })).filter((p) => Number.isFinite(p.v));
      html += `<div class="card chart-card" style="margin-top:12px"><h3>${esc(t.emoji || '')} ${esc(t.name)}</h3>`;
      if (!pts.length) {
        html += `<div class="sub">Chưa có số liệu trong ${rangeName} qua.</div></div>`;
        continue;
      }
      const first = pts[0].v, last = pts[pts.length - 1].v, diff = last - first;
      html += `<div class="sub">Mới nhất <b style="color:var(--ink)">${fmtNum(last)} ${esc(t.unit)}</b>${pts.length > 1 ? ` · thay đổi ${diff > 0 ? '+' : diff < 0 ? '−' : '±'}${fmtNum(Math.abs(diff))} ${esc(t.unit)} so với ${fmtDM(pts[0].k)}` : ''}</div>
        <div class="chart">${lineChartSVG('n-' + t.id, pts, start, today, W, t.unit)}</div>
        <details class="table-view"><summary>Xem dạng bảng</summary><div class="table-scroll"><table>
          <thead><tr><th>Ngày</th><th>${esc(t.unit || 'Giá trị')}</th></tr></thead>
          <tbody>${pts.slice().reverse().map((p) => `<tr><td>${fmtDMY(p.k)}</td><td>${fmtNum(p.v)}</td></tr>`).join('')}</tbody>
        </table></div></details></div>`;
    }

    // Photo gallery (toàn bộ thời gian)
    for (const t of state.tasks.filter((x) => x.type === 'photo')) {
      const list = Object.keys(state.logs).filter((k) => photos[state.logs[k]?.[t.id]]).sort().reverse();
      html += `<div class="card chart-card" style="margin-top:12px"><h3>${esc(t.emoji || '')} ${esc(t.name)}</h3>
        <div class="sub">${list.length} ảnh · mới nhất trước</div>`;
      html += list.length
        ? `<div class="gallery">${list.slice(0, 60).map((k) => `<button data-act="viewphoto" data-id="${t.id}" data-k="${k}" aria-label="Ảnh ngày ${fmtDMY(k)}"><img src="${photos[state.logs[k][t.id]]}" alt="" loading="lazy"><span>${fmtDM(k)}</span></button>`).join('')}</div>`
        : '<div class="muted small">Chưa có ảnh nào.</div>';
      html += '</div>';
    }

    $('#tab-stats').innerHTML = html;
  }

  /* ---------------- Score tab ---------------- */
  const FINE_IDEAS = ['Chuyển 50k vào quỹ', '50 cái hít đất', 'Chạy thêm 2 km', 'Không ăn vặt 1 ngày', 'Dọn dẹp nhà'];
  const periodLabel = (t, k) => (t.period === 'week' ? `Tuần ${fmtDM(k)} – ${fmtDM(addDays(k, 6))}` : `${DOW[dowIdx(k)]} ${fmtDMY(k)}`);
  const evChip = (e) => `<span class="pts ${e.pass ? 'plus' : e.fine ? 'paid' : 'minus'}">${esc(e.t.emoji || '')} ${esc(e.t.name)} ${e.pass ? signed(REWARD()) : e.fine ? 'đã phạt' : signed(-PENALTY())}</span>`;

  function renderScore() {
    const today = todayKey();
    const W = Math.max(280, ($('#tab-score').clientWidth || 340) - 28);
    const R = REWARD(), P = PENALTY();
    const ev = scoreEvents();
    const pass = ev.filter((e) => e.pass);
    const fails = ev.filter((e) => !e.pass);
    const paid = fails.filter((e) => e.fine);
    const unpaid = fails.filter((e) => !e.fine);
    const total = totalScore();
    const start = state.settings.scoreStart || today;
    lineCharts.delete('score');

    let html = `
      <div class="card score-hero">
        <div class="k">Tổng điểm</div>
        <div class="big ${total < 0 ? 'neg' : ''}">${signed(total)}</div>
        <div class="small muted">Tính từ ${fmtDMY(start)} · đạt ${signed(R)} · trượt ${signed(-P)}</div>
        <div class="score-break">
          <div><b class="num">${pass.length}</b><span>lần đạt</span><em class="pos-text">${signed(pass.length * R)}</em></div>
          <div><b class="num">${fails.length}</b><span>lần trượt</span><em class="neg-text">${signed(-fails.length * P)}</em></div>
          <div><b class="num">${paid.length}</b><span>đã đóng phạt</span><em class="pos-text">${signed(paid.length * P)}</em></div>
        </div>
      </div>`;

    // Điểm tích luỹ 30 ngày gần nhất
    const cStart = start > addDays(today, -29) ? start : addDays(today, -29);
    let cum = scoreBetween(null, addDays(cStart, -1));
    const byDay = {};
    for (const e of ev) if (e.at >= cStart && e.at <= today) byDay[e.at] = (byDay[e.at] || 0) + evPoints(e);
    const pts = rangeKeys(cStart, today).map((k) => ({ k, v: (cum += byDay[k] || 0) }));
    html += `<div class="card chart-card" style="margin-top:12px"><h3>Điểm tích luỹ</h3>`;
    html += pts.length >= 2
      ? `<div class="sub">${pts.length} ngày gần nhất · điểm cuối mỗi ngày</div><div class="chart">${lineChartSVG('score', pts, cStart, today, W, 'điểm')}</div>`
      : '<div class="sub">Biểu đồ sẽ hiện khi có từ 2 ngày tính điểm trở lên.</div>';
    html += '</div>';

    // Chưa đóng phạt
    html += `<div class="section-title"><h2>Chưa đóng phạt</h2><span class="small muted">${unpaid.length ? signed(-unpaid.length * P) + ' điểm' : ''}</span></div>`;
    html += unpaid.length
      ? `<div class="card list">${unpaid.slice().reverse().map((e) => `
          <div class="fine-row">
            <span class="task-emoji sm" aria-hidden="true">${esc(e.t.emoji || '⭐')}</span>
            <div class="grow"><div class="nm">${esc(e.t.name)}</div><div class="small muted">${periodLabel(e.t, e.k)} · <span class="neg-text">${signed(-P)}</span></div></div>
            <button class="btn small primary" data-act="payfine" data-key="${esc(fineKey(e.t, e.k))}">Đóng phạt</button>
          </div>`).join('')}</div>`
      : '<div class="card empty small">🎉 Không có lần trượt nào cần đóng phạt.</div>';

    // Đã đóng phạt
    if (paid.length) {
      const sorted = paid.slice().sort((a, b) => (b.fine.paidAt || '').localeCompare(a.fine.paidAt || '') || (b.at < a.at ? -1 : 1));
      html += `<div class="section-title"><h2>Đã đóng phạt</h2><span class="small muted">${signed(paid.length * P)} điểm</span></div>
        <div class="card list">${sorted.slice(0, 50).map((e) => `
          <div class="fine-row">
            <span class="task-emoji sm" aria-hidden="true">${esc(e.t.emoji || '⭐')}</span>
            <div class="grow"><div class="nm">${esc(e.t.name)} <span class="small muted">· ${periodLabel(e.t, e.k)}</span></div>
              <div class="fine-note">“${esc(e.fine.note)}”</div>
              <div class="small muted">Đóng ngày ${fmtDMY(e.fine.paidAt)} · <span class="pos-text">${signed(P)}</span></div></div>
            <button class="btn small ghost" data-act="unpay" data-key="${esc(fineKey(e.t, e.k))}">Huỷ</button>
          </div>`).join('')}</div>`;
    }

    // Lịch sử
    let hist = '';
    const upcoming = ev.filter((e) => e.at > today);
    if (upcoming.length) {
      hist += `<div class="hist-day"><div class="hist-head"><b>Tuần này <span class="small muted">(chốt vào CN)</span></b><span class="num pos-text">${signed(upcoming.reduce((a, e) => a + evPoints(e), 0))}</span></div>
        <div class="hist-items">${upcoming.map(evChip).join('')}</div></div>`;
    }
    const hFrom = addDays(today, -13) > start ? addDays(today, -13) : start;
    for (const d of rangeKeys(hFrom, today).reverse()) {
      const list = ev.filter((e) => e.at === d);
      if (!list.length) continue;
      const net = list.reduce((a, e) => a + evPoints(e), 0);
      hist += `<div class="hist-day"><div class="hist-head"><b>${d === today ? 'Hôm nay' : DOW_FULL[dowIdx(d)] + ' ' + fmtDM(d)}</b><span class="num ${net < 0 ? 'neg-text' : 'pos-text'}">${signed(net)}</span></div>
        <div class="hist-items">${list.map(evChip).join('')}</div></div>`;
    }
    html += `<div class="section-title"><h2>Lịch sử 14 ngày</h2></div>
      <div class="card list">${hist || '<div class="empty small">Chưa có điểm nào. Hoàn thành một việc hôm nay để nhận điểm đầu tiên!</div>'}</div>
      <p class="footnote">Việc hằng ngày được chấm mỗi ngày, việc hằng tuần được chấm khi hết tuần (CN). Đạt = đạt mức yêu cầu đầu tiên. Việc chưa xong hôm nay chỉ bị trừ khi đã qua ngày.</p>`;
    $('#tab-score').innerHTML = html;
  }

  const fineDlg = $('#fineDlg');
  const fineForm = $('#fineForm');
  let fineTarget = null;

  function openFineDlg(key) {
    const e = scoreEvents().find((x) => !x.pass && fineKey(x.t, x.k) === key);
    if (!e) return;
    fineTarget = key;
    $('#fineWhat').innerHTML = `${esc(e.t.emoji || '')} <b>${esc(e.t.name)}</b> · ${periodLabel(e.t, e.k)} · trượt <b class="neg-text">${signed(-PENALTY())}</b>`;
    $('#fineSubmit').textContent = `Đã đóng phạt (${signed(PENALTY())})`;
    fineForm.elements.namedItem('note').value = '';
    $('#fineError').textContent = '';
    const used = Object.values(state.fines).sort((a, b) => (b.paidAt || '').localeCompare(a.paidAt || '')).map((f) => f.note);
    const ideas = [...new Set([...used, ...FINE_IDEAS])].slice(0, 6);
    $('#fineSuggest').innerHTML = ideas.map((x) => `<button type="button" class="chip" data-fill="${esc(x)}">${esc(x)}</button>`).join('');
    fineDlg.showModal();
  }
  fineForm.addEventListener('click', (e) => {
    const b = e.target.closest('[data-fill]');
    if (b) fineForm.elements.namedItem('note').value = b.dataset.fill;
  });
  fineForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const note = fineForm.elements.namedItem('note').value.trim();
    if (!note) { $('#fineError').textContent = 'Hãy ghi lại bạn đã đóng phạt bằng gì.'; return; }
    const key = fineTarget;
    mutate(() => { state.fines[key] = { note, paidAt: todayKey() }; });
    fineDlg.close();
    renderAll();
  });

  /* ---------------- Settings tab ---------------- */
  function storageChars() {
    let n = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      n += k.length + (localStorage.getItem(k) || '').length;
    }
    return n;
  }

  function renderSettings() {
    const used = storageChars();
    const quota = 5 * 1024 * 1024;
    const photoCount = Object.keys(photos).length;
    $('#tab-settings').innerHTML = `
      <div class="section-title" style="margin-top:6px"><h2>Điểm số</h2></div>
      <div class="card">
        <div class="setting">
          <div class="set-grid">
            <label class="field"><span>Điểm khi đạt</span><input type="number" inputmode="numeric" min="0" step="1" id="setReward" value="${REWARD()}"></label>
            <label class="field"><span>Điểm trừ khi trượt</span><input type="number" inputmode="numeric" min="0" step="1" id="setPenalty" value="${PENALTY()}"></label>
          </div>
          <label class="field"><span>Tính điểm từ ngày</span><input type="date" id="setScoreStart" value="${esc(state.settings.scoreStart)}" max="${todayKey()}"></label>
          <span class="small muted">Đổi các giá trị này sẽ tính lại điểm cho toàn bộ lịch sử. Những ngày trước “tính điểm từ ngày” không bị trừ điểm.</span>
        </div>
      </div>

      <div class="section-title"><h2>Chuỗi ngày</h2></div>
      <div class="card">
        <div class="setting">
          <div class="setting-head"><span>Ngưỡng “ngày đạt chuẩn”</span><b id="thrVal">${state.settings.streakThreshold}%</b></div>
          <input type="range" min="50" max="100" step="5" value="${state.settings.streakThreshold}" id="thrRange" aria-label="Ngưỡng ngày đạt chuẩn">
          <span class="small muted">Một ngày được tính vào chuỗi 🔥 khi bạn hoàn thành ít nhất mức này trong các việc hằng ngày.</span>
        </div>
      </div>

      <div class="section-title"><h2>Dữ liệu</h2></div>
      <div class="card">
        <div class="setting">
          <div class="setting-head"><span>Dung lượng đã dùng</span><b>${(used / 1024).toFixed(0)} KB</b></div>
          <div class="storage-bar"><i style="width:${Math.min(100, (used / quota) * 100)}%"></i></div>
          <span class="small muted">Trình duyệt cho khoảng 5 MB. ${photoCount} ảnh đã lưu (ảnh được nén còn ~60–100 KB mỗi ảnh). Dữ liệu chỉ nằm trên thiết bị này.</span>
        </div>
        <div class="setting">
          <span>Sao lưu &amp; khôi phục</span>
          <div class="btn-row">
            <button class="btn" data-act="export">⬇ Xuất file</button>
            <label class="btn">⬆ Nhập file<input type="file" accept="application/json,.json" id="importFile" hidden></label>
          </div>
          <span class="small muted">Nên xuất file định kỳ: xoá dữ liệu trình duyệt sẽ làm mất toàn bộ lịch sử.</span>
        </div>
        <div class="setting">
          <span>Bắt đầu lại</span>
          <div class="btn-row">
            <button class="btn danger" data-act="reset">Xoá toàn bộ dữ liệu</button>
          </div>
        </div>
      </div>
      <p class="footnote" style="text-align:center">Habit Quest · lưu bằng localStorage, không cần tài khoản.</p>`;
  }

  function exportData() {
    const blob = new Blob([JSON.stringify({ app: 'habit-quest', version: 1, exportedAt: new Date().toISOString(), state, photos })], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `habit-quest-${todayKey()}.json`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    toast('Đã xuất dữ liệu');
  }

  async function importData(file) {
    try {
      const data = JSON.parse(await file.text());
      if (!data || !data.state || !Array.isArray(data.state.tasks)) throw new Error('bad');
      if (!confirm('Nhập file sẽ thay thế toàn bộ dữ liệu hiện tại. Tiếp tục?')) return;
      const prevState = state, prevPhotos = photos;
      state = normalize(data.state);
      photos = data.photos && typeof data.photos === 'object' ? data.photos : {};
      if (!save() || !savePhotos()) { state = prevState; photos = prevPhotos; save(); savePhotos(); return; }
      viewDate = todayKey();
      renderAll();
      toast('Đã nhập dữ liệu');
    } catch {
      toast('File không hợp lệ', 'error');
    }
  }

  /* ---------------- Tabs & render ---------------- */
  let currentTab = 'today';
  const RENDER = { today: renderToday, quests: renderQuests, score: renderScore, stats: renderStats, settings: renderSettings };

  function showTab(name) {
    if (!RENDER[name]) name = 'today';
    currentTab = name;
    hideTip();
    $$('.tab').forEach((s) => { s.hidden = s.dataset.tab !== name; });
    $$('.tabbtn').forEach((b) => (b.dataset.go === name ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
    RENDER[name]();
    if (location.hash !== '#' + name) history.replaceState(null, '', '#' + name);
    scrollTo({ top: 0 });
  }
  function renderAll() {
    renderHeader();
    RENDER[currentTab]();
  }

  $$('.tabbtn').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.go)));
  $('#topbar').addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) showTab(b.dataset.go); });

  /* ---------------- Events ---------------- */
  const main = $('#main');

  main.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act, id = el.dataset.id, k = viewDate;
    const t = id ? getTask(id) : null;

    switch (act) {
      case 'opendate': {
        const inp = $('#datePick');
        if (e.target !== inp && inp?.showPicker) { try { inp.showPicker(); } catch { /* ignore */ } }
        break;
      }
      case 'prev': viewDate = addDays(viewDate, -1); renderToday(); break;
      case 'next': if (viewDate < todayKey()) { viewDate = addDays(viewDate, 1); renderToday(); } break;
      case 'today': viewDate = todayKey(); renderToday(); break;
      case 'toggle':
        mutate(() => setLog(k, id, state.logs[k]?.[id] != null ? null : 1));
        renderToday();
        if (navigator.vibrate) navigator.vibrate(12);
        break;
      case 'inc':
      case 'dec': {
        const v = dayValue(t, k) + (act === 'inc' ? 1 : -1);
        mutate(() => setLog(k, id, v > 0 ? v : null));
        renderToday();
        break;
      }
      case 'setcount': {
        const cur = dayValue(t, k);
        const ans = prompt(`${t.name} – nhập số ${unitFor(t)}:`, cur || '');
        if (ans == null) break;
        const v = Number(String(ans).trim().replace(',', '.'));
        if (!Number.isFinite(v) || v < 0) { toast('Hãy nhập một số ≥ 0', 'error'); break; }
        mutate(() => setLog(k, id, v > 0 ? v : null));
        renderToday();
        break;
      }
      case 'viewphoto': {
        const day = el.dataset.k || k;
        openPhoto(state.logs[day]?.[id], `${t?.name || ''} · ${DOW_FULL[dowIdx(day)]} ${fmtDMY(day)}`);
        break;
      }
      case 'delphoto':
        if (!confirm('Xoá ảnh này?')) break;
        removePhoto(state.logs[k]?.[id]);
        mutate(() => setLog(k, id, null));
        renderToday();
        break;
      case 'newtask': openTaskDlg(null); break;
      case 'edit': openTaskDlg(id); break;
      case 'up':
      case 'down': {
        const i = state.tasks.findIndex((x) => x.id === id);
        const j = act === 'up' ? i - 1 : i + 1;
        if (j < 0 || j >= state.tasks.length) break;
        [state.tasks[i], state.tasks[j]] = [state.tasks[j], state.tasks[i]];
        save();
        renderQuests();
        $(`#tab-quests [data-act="${act}"][data-id="${id}"]`)?.focus({ preventScroll: true });
        break;
      }
      case 'payfine': openFineDlg(el.dataset.key); break;
      case 'unpay':
        if (!confirm('Huỷ ghi nhận đóng phạt này? Điểm sẽ bị trừ lại.')) break;
        mutate(() => { delete state.fines[el.dataset.key]; });
        renderScore();
        break;
      case 'goscore': showTab('score'); break;
      case 'range': statRange = el.dataset.v; renderStats(); break;
      case 'export': exportData(); break;
      case 'reset':
        if (!confirm('Xoá toàn bộ nhiệm vụ, lịch sử, ảnh và điểm? Không thể hoàn tác.')) break;
        localStorage.removeItem(KEY);
        localStorage.removeItem(PHOTO_KEY);
        state = defaultState();
        photos = {};
        save();
        viewDate = todayKey();
        renderAll();
        toast('Đã đặt lại, nhiệm vụ mẫu đã được tạo');
        break;
    }
  });

  main.addEventListener('change', async (e) => {
    const el = e.target;
    if (el.id === 'datePick') {
      if (el.value) { viewDate = el.value > todayKey() ? todayKey() : el.value; renderToday(); }
      return;
    }
    if (el.id === 'importFile') {
      if (el.files[0]) await importData(el.files[0]);
      el.value = '';
      return;
    }
    if (el.id === 'thrRange') {
      state.settings.streakThreshold = Number(el.value);
      save(); renderHeader();
      return;
    }
    if (el.id === 'setReward' || el.id === 'setPenalty') {
      const v = Math.max(0, Math.round(Number(el.value) || 0));
      state.settings[el.id === 'setReward' ? 'reward' : 'penalty'] = v;
      el.value = v;
      save(); renderHeader();
      return;
    }
    if (el.id === 'setScoreStart') {
      if (el.value) {
        state.settings.scoreStart = el.value > todayKey() ? todayKey() : el.value;
        save(); renderHeader();
      }
      return;
    }
    const act = el.dataset.act, id = el.dataset.id, k = viewDate;
    if (act === 'num') {
      const raw = el.value.trim().replace(',', '.');
      if (raw === '') { mutate(() => setLog(k, id, null)); renderToday(); return; }
      const v = Number(raw);
      if (!Number.isFinite(v)) { toast('Hãy nhập một số', 'error'); return; }
      mutate(() => setLog(k, id, v));
      renderToday();
    } else if (act === 'photo') {
      const file = el.files?.[0];
      if (!file) return;
      try {
        const data = await compressImage(file);
        const pid = uid();
        const old = state.logs[k]?.[id];
        photos[pid] = data;
        if (!savePhotos()) { delete photos[pid]; return; }
        if (old) removePhoto(old);
        mutate(() => setLog(k, id, pid));
        renderToday();
      } catch {
        toast('Không đọc được ảnh này', 'error');
      }
    }
  });

  main.addEventListener('input', (e) => {
    if (e.target.id === 'noteArea') {
      const v = e.target.value;
      if (v.trim()) state.notes[viewDate] = v; else delete state.notes[viewDate];
      clearTimeout(main._noteT);
      main._noteT = setTimeout(save, 400);
    } else if (e.target.id === 'thrRange') {
      $('#thrVal').textContent = e.target.value + '%';
    }
  });

  // Tooltip cho biểu đồ (chuột & cảm ứng)
  main.addEventListener('pointerover', (e) => {
    const el = e.target.closest('[data-tip]');
    if (!el) return;
    const b = el.getBoundingClientRect();
    if (el.classList.contains('hit')) {
      $$('.chart .active').forEach((x) => x.classList.remove('active'));
      el.nextElementSibling?.classList.add('active');
      const bar = el.nextElementSibling?.getBoundingClientRect();
      const top = bar && bar.height ? bar.top : b.bottom - 4;
      showTip(el.dataset.tip, b.left + b.width / 2, top);
    } else {
      showTip(el.dataset.tip, b.left + b.width / 2, b.top);
    }
  });
  main.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('[data-tip], .line-overlay')) hideTip();
    else if (e.target.closest('.line-overlay')) onLinePointer(e);
  });
  main.addEventListener('pointermove', onLinePointer);
  main.addEventListener('pointerout', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (e.target.closest('[data-tip]') && !e.relatedTarget?.closest?.('[data-tip]')) hideTip();
    if (e.target.closest('.line-overlay')) {
      hideTip();
      const g = $('.xh', e.target.ownerSVGElement);
      g?.setAttribute('visibility', 'hidden');
    }
  });
  addEventListener('scroll', hideTip, { passive: true });

  let resizeT;
  addEventListener('resize', () => {
    clearTimeout(resizeT);
    resizeT = setTimeout(() => { if (currentTab === 'stats') renderStats(); }, 150);
  });

  // Qua ngày mới khi app vẫn mở
  let lastDay = todayKey();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    const t = todayKey();
    if (t !== lastDay) {
      if (viewDate === lastDay) viewDate = t;
      lastDay = t;
      renderAll();
    }
  });

  // Đồng bộ khi mở nhiều tab
  addEventListener('storage', (e) => {
    if (e.key === KEY || e.key === PHOTO_KEY) { state = load(); photos = loadPhotos(); evCache = null; renderAll(); }
  });

  /* ---------------- Init ---------------- */
  save(); // ghi lại cài đặt mặc định mới (vd. ngày bắt đầu tính điểm) cho dữ liệu cũ
  renderHeader();
  showTab(location.hash.slice(1) || 'today');
})();
