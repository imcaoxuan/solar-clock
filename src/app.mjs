import {sun, tzOffset, plan, solarClock, latitudeModel, dateAt, dayWindow} from './solar.mjs';

const DAY = 86400000;
const KEY = 'solar-clock-v1';
const DEFAULTS = {lat: 31.2304, lon: 121.4737, tz: 'Asia/Shanghai', date: '', target: '23:00', strength: 0.25, cap: 60};
const CITIES = [
  ['上海', 31.2304, 121.4737, 'Asia/Shanghai'],
  ['北京', 39.9042, 116.4074, 'Asia/Shanghai'],
  ['乌鲁木齐', 43.8256, 87.6168, 'Asia/Shanghai'],
  ['拉萨', 29.652, 91.1721, 'Asia/Shanghai'],
  ['加德满都', 27.7172, 85.324, 'Asia/Kathmandu'],
  ['东京', 35.6762, 139.6503, 'Asia/Tokyo'],
  ['纽约', 40.7128, -74.006, 'America/New_York'],
  ['洛杉矶', 34.0522, -118.2437, 'America/Los_Angeles'],
  ['伦敦', 51.5074, -0.1278, 'Europe/London'],
  ['悉尼', -33.8688, 151.2093, 'Australia/Sydney'],
  ['雷克雅未克', 64.1466, -21.9426, 'Atlantic/Reykjavik'],
];
const SUN_CX = 300;
const SUN_BASE = 170;
const SUN_R = 150;

const el = {};
const pad = v => String(v).padStart(2, '0');
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const signed = (v, digits = 0) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(digits);

let state;
let tickCount = 0;

function validTz(tz) {
  try {
    new Intl.DateTimeFormat('en-US', {timeZone: tz});
    return true;
  } catch {
    return false;
  }
}

function num(v, lo, hi, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? clamp(n, lo, hi) : fallback;
}

function lookupTz(lat, lon) {
  try {
    return typeof globalThis.tzlookup === 'function' ? globalThis.tzlookup(lat, lon) : null;
  } catch {
    return null;
  }
}

function normalize(raw) {
  const s = {...DEFAULTS, ...(raw || {})};
  s.lat = num(s.lat, -90, 90, DEFAULTS.lat);
  s.lon = num(s.lon, -180, 180, DEFAULTS.lon);
  s.tz = typeof s.tz === 'string' && validTz(s.tz) ? s.tz : DEFAULTS.tz;
  s.target = /^([01]\d|2[0-3]):[0-5]\d$/.test(s.target || '') ? s.target : DEFAULTS.target;
  s.strength = num(s.strength, 0, 1, DEFAULTS.strength);
  s.cap = num(s.cap, 0, 240, DEFAULTS.cap);
  const dateOk = /^\d{4}-\d{2}-\d{2}$/.test(s.date || '') && Number.isFinite(Date.parse(s.date + 'T00:00:00Z'));
  s.date = dateOk ? s.date : '';
  return s;
}

function loadState() {
  let raw = {};
  try {
    raw = JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {}
  const s = normalize(raw);
  if (!s.date) s.date = dateAt(Date.now(), s.tz);
  return s;
}

function saveState() {
  try {
    localStorage.setItem(KEY, JSON.stringify({
      lat: state.lat,
      lon: state.lon,
      tz: state.tz,
      date: state.date,
      target: state.target,
      strength: state.strength,
      cap: state.cap,
    }));
  } catch {}
}

const fmtCache = new Map();
function timeInTz(ms, tz, withSeconds = true) {
  const key = (withSeconds ? 's|' : 'm|') + tz;
  let f = fmtCache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      hour: '2-digit',
      minute: '2-digit',
      ...(withSeconds ? {second: '2-digit'} : {}),
    });
    fmtCache.set(key, f);
  }
  const p = {};
  for (const {type, value} of f.formatToParts(ms)) p[type] = value;
  return withSeconds ? `${p.hour}:${p.minute}:${p.second}` : `${p.hour}:${p.minute}`;
}

function fmtMsOfDay(msOfDay) {
  const t = Math.floor((((msOfDay % DAY) + DAY) % DAY) / 1000);
  return `${pad(Math.floor(t / 3600))}:${pad(Math.floor(t / 60) % 60)}:${pad(t % 60)}`;
}

function utcLabel(tz, ms) {
  const off = tzOffset(ms, tz);
  const a = Math.abs(off);
  return `UTC${off < 0 ? '−' : '+'}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}

function localPlanLabel(instant, planDate) {
  const d = dateAt(instant, state.tz);
  const diff = Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse(planDate + 'T00:00:00Z')) / DAY);
  const suffix = diff === 0 ? '' : diff === 1 ? '（次日）' : diff === -1 ? '（前日）' : `（${signed(diff)} 天）`;
  return `${d.slice(5)} ${timeInTz(instant, state.tz, false)}${suffix}`;
}

function setStatus(text) {
  el.status.textContent = text;
}

function show(node, visible) {
  if (visible) node.removeAttribute('hidden');
  else node.setAttribute('hidden', '');
}

function renderClocks(now) {
  const {tz, lon, lat, strength, cap} = state;
  el.clockLocal.textContent = timeInTz(now, tz);
  const solarNow = solarClock(now, lon);
  el.clockSolar.textContent = fmtMsOfDay(solarNow);
  const deltaNow = latitudeModel(now, lat, strength, cap).delta ?? 0;
  el.clockRef.textContent = fmtMsOfDay(solarNow - deltaNow * 60000);
}

function renderPlan(now) {
  const s = state;
  const date = s.date || dateAt(now, s.tz);
  const p = plan(date, s.target, s.lat, s.lon, s.tz, s.strength, s.cap);
  const sunNow = sun(now);

  el.metaLocal.textContent = `时区 ${s.tz} · ${utcLabel(s.tz, now)}`;
  el.planLocal.textContent = `目标太阳时 ${s.target} → 当地 ${localPlanLabel(p.pure, date)}`;

  el.metaSolar.textContent = `均时差 ${signed(sunNow.eot, 1)} 分钟 · 经度修正 ${signed(4 * s.lon, 1)} 分钟`;
  el.planSolar.textContent = `选中太阳日 ${date.slice(5)} · 目标即本钟 ${s.target}`;

  if (p.model.delta == null) {
    el.metaRef.textContent = `${p.model.polar === 'day' ? '极昼' : '极夜'} · 模型停用`;
    el.planRef.textContent = '该日参考时不可用';
  } else if (!s.strength) {
    el.metaRef.textContent = 'Δ 0 分钟 · 模型已关闭';
    el.planRef.textContent = `目标 ${s.target} → 当地 ${localPlanLabel(p.adjusted, date)}`;
  } else {
    el.metaRef.textContent = `Δ ${signed(p.model.delta)} 分钟 · 强度 ${Math.round(s.strength * 100)}% · 上限 ${s.cap} 分钟`;
    el.planRef.textContent = `目标 ${s.target} → 当地 ${localPlanLabel(p.adjusted, date)}`;
  }
}

function renderSun(now) {
  const {lat, lon, tz} = state;
  const w = dayWindow(now, lat, lon);
  el.sunArc.classList.toggle('night', w.polar === 'night');
  if (w.polar) {
    show(el.sunDot, false);
    show(el.sunDrop, false);
    el.sunRise.textContent = '日出 —';
    el.sunSet.textContent = '日落 —';
    el.sunMeta.textContent = w.polar === 'day' ? '极昼 · 太阳全天不落' : '极夜 · 太阳全天不升';
    return;
  }
  el.sunRise.textContent = `日出 ${timeInTz(w.rise, tz, false)}`;
  el.sunSet.textContent = `日落 ${timeInTz(w.set, tz, false)}`;
  const total = Math.round(w.lengthH * 60);
  el.sunMeta.textContent = `昼长 ${Math.floor(total / 60)} 小时 ${total % 60} 分`;
  const frac = (now - w.rise) / (w.set - w.rise);
  const inDay = frac >= 0 && frac <= 1;
  show(el.sunDot, inDay);
  show(el.sunDrop, inDay);
  if (inDay) {
    const x = SUN_CX - SUN_R * Math.cos(frac * Math.PI);
    const y = SUN_BASE - SUN_R * Math.sin(frac * Math.PI);
    const xs = x.toFixed(1);
    const ys = y.toFixed(1);
    el.sunDot.setAttribute('cx', xs);
    el.sunDot.setAttribute('cy', ys);
    el.sunDrop.setAttribute('x1', xs);
    el.sunDrop.setAttribute('y1', ys);
    el.sunDrop.setAttribute('x2', xs);
    el.sunDrop.setAttribute('y2', String(SUN_BASE));
  }
}

function syncControls() {
  el.inDate.value = state.date;
  el.inTarget.value = state.target;
  el.inLat.value = String(+state.lat.toFixed(4));
  el.inLon.value = String(+state.lon.toFixed(4));
  el.inTz.value = state.tz;
  el.inTz.classList.remove('invalid');
  el.inStrength.value = String(Math.round(state.strength * 100));
  el.outStrength.textContent = state.strength ? `${Math.round(state.strength * 100)}%` : '已关闭';
  el.inCap.value = String(state.cap);
}

function commit() {
  saveState();
  const now = Date.now();
  renderPlan(now);
  renderSun(now);
}

function applyCoords(which) {
  const input = which === 'lat' ? el.inLat : el.inLon;
  const v = which === 'lat' ? num(input.value, -90, 90, NaN) : num(input.value, -180, 180, NaN);
  if (!Number.isFinite(v)) {
    syncControls();
    return;
  }
  state[which] = v;
  const tz = lookupTz(state.lat, state.lon);
  if (tz) state.tz = tz;
  syncControls();
  commit();
}

function populateCities() {
  for (const [name] of CITIES) {
    const opt = document.createElement('option');
    opt.value = name;
    opt.textContent = name;
    el.inCity.append(opt);
  }
}

function bind() {
  el.inDate.addEventListener('change', () => {
    state.date = el.inDate.value || dateAt(Date.now(), state.tz);
    syncControls();
    commit();
  });

  el.inTarget.addEventListener('change', () => {
    if (/^([01]\d|2[0-3]):[0-5]\d$/.test(el.inTarget.value)) {
      state.target = el.inTarget.value;
      commit();
    } else {
      syncControls();
    }
  });

  el.inLat.addEventListener('change', () => applyCoords('lat'));
  el.inLon.addEventListener('change', () => applyCoords('lon'));

  el.inTz.addEventListener('change', () => {
    const tz = el.inTz.value.trim();
    if (!validTz(tz)) {
      el.inTz.classList.add('invalid');
      setStatus(`无效时区：${tz}`);
      return;
    }
    state.tz = tz;
    el.inTz.classList.remove('invalid');
    syncControls();
    commit();
    setStatus(`时区已设为 ${tz}`);
  });

  el.inStrength.addEventListener('input', () => {
    state.strength = clamp(Number(el.inStrength.value) / 100, 0, 1);
    el.outStrength.textContent = state.strength ? `${Math.round(state.strength * 100)}%` : '已关闭';
    saveState();
    renderPlan(Date.now());
  });

  el.inCap.addEventListener('change', () => {
    state.cap = num(el.inCap.value, 0, 240, state.cap);
    syncControls();
    commit();
  });

  el.inCity.addEventListener('change', () => {
    const city = CITIES.find(c => c[0] === el.inCity.value);
    el.inCity.value = '';
    if (!city) return;
    const [name, lat, lon, tz] = city;
    state.lat = lat;
    state.lon = lon;
    state.tz = lookupTz(lat, lon) || tz;
    syncControls();
    commit();
    setStatus(`已选择 ${name}（${state.tz}）`);
  });

  el.btnGeo.addEventListener('click', () => {
    if (!navigator.geolocation) {
      setStatus('此浏览器不支持定位');
      return;
    }
    setStatus('正在定位…');
    navigator.geolocation.getCurrentPosition(pos => {
      state.lat = +pos.coords.latitude.toFixed(6);
      state.lon = +pos.coords.longitude.toFixed(6);
      state.tz = lookupTz(state.lat, state.lon) || state.tz;
      syncControls();
      commit();
      setStatus(`已定位 ${state.lat.toFixed(4)}, ${state.lon.toFixed(4)}（${state.tz}）`);
    }, err => setStatus(`定位失败：${err.message}`), {enableHighAccuracy: true, timeout: 10000, maximumAge: 60000});
  });

  el.btnReset.addEventListener('click', () => {
    try {
      localStorage.removeItem(KEY);
    } catch {}
    state = normalize({...DEFAULTS, date: dateAt(Date.now(), DEFAULTS.tz)});
    syncControls();
    commit();
    setStatus('已恢复默认');
  });
}

function init() {
  const ids = [
    'clockLocal', 'clockSolar', 'clockRef', 'metaLocal', 'metaSolar', 'metaRef',
    'planLocal', 'planSolar', 'planRef', 'sunArc', 'sunBase', 'sunDrop', 'sunDot',
    'sunRise', 'sunSet', 'sunMeta', 'inDate', 'inTarget', 'inCity', 'btnGeo',
    'inLat', 'inLon', 'inTz', 'inStrength', 'outStrength', 'inCap', 'btnReset', 'status',
  ];
  for (const id of ids) el[id] = document.getElementById(id.replace(/[A-Z]/g, m => '-' + m.toLowerCase()));

  state = loadState();
  populateCities();
  bind();
  syncControls();
  commit();

  if (typeof globalThis.tzlookup !== 'function') {
    setStatus('提示：tz.js 未加载，时区不会随坐标自动更新');
  }

  const tick = () => {
    const now = Date.now();
    renderClocks(now);
    if (tickCount++ % 4 === 0) {
      renderPlan(now);
      renderSun(now);
    }
  };
  tick();
  setInterval(tick, 250);
}

init();
