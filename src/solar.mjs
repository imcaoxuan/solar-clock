const DAY = 86400000;
const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;
const HORIZON = -0.833;

function julianCenturies(ms) {
  return (ms / DAY + 2440587.5 - 2451545) / 36525;
}

export function sun(ms) {
  const T = julianCenturies(ms);
  const L0 = ((280.46646 + T * (36000.76983 + T * 0.0003032)) % 360 + 360) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(M * RAD) * (1.914602 - T * (0.004817 + 0.000014 * T))
    + Math.sin(2 * M * RAD) * (0.019993 - 0.000101 * T)
    + Math.sin(3 * M * RAD) * 0.000289;
  const omega = 125.04 - 1934.136 * T;
  const lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(omega * RAD);
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(omega * RAD);
  const decl = Math.asin(Math.sin(eps * RAD) * Math.sin(lambda * RAD)) * DEG;
  const y = Math.tan(eps * RAD / 2) ** 2;
  const eot = 4 * DEG * (
    y * Math.sin(2 * L0 * RAD)
    - 2 * e * Math.sin(M * RAD)
    + 4 * e * y * Math.sin(M * RAD) * Math.cos(2 * L0 * RAD)
    - 0.5 * y * y * Math.sin(4 * L0 * RAD)
    - 1.25 * e * e * Math.sin(2 * M * RAD)
  );
  return {decl, eot};
}

export function solarClock(ms, lon) {
  return (((ms + (4 * lon + sun(ms).eot) * 60000) % DAY) + DAY) % DAY;
}

function solveSolar(targetEpoch, lon) {
  let t = targetEpoch - 4 * lon * 60000;
  for (let i = 0; i < 6; i++) {
    const next = targetEpoch - (4 * lon + sun(t).eot) * 60000;
    if (Math.abs(next - t) < 0.02) return next;
    t = next;
  }
  return t;
}

function dayLengthHours(lat, decl) {
  if (Math.abs(lat) >= 90) return null;
  const cosH = (Math.sin(HORIZON * RAD) - Math.sin(lat * RAD) * Math.sin(decl * RAD))
    / (Math.cos(lat * RAD) * Math.cos(decl * RAD));
  if (!(cosH >= -1 && cosH <= 1)) return null;
  return 2 * Math.acos(cosH) * DEG / 15;
}

export function latitudeModel(ms, lat, strength = 0.25, cap = 60) {
  const {decl} = sun(ms);
  const h = dayLengthHours(lat, decl);
  if (h == null) return {delta: null, polar: decl * lat > 0 ? 'day' : 'night', dayLengthH: null};
  if (!strength) return {delta: 0, polar: null, dayLengthH: h};
  const hEq = dayLengthHours(0, decl);
  const lim = Math.abs(cap);
  let delta = Math.max(-lim, Math.min(lim, (h - hEq) / 2 * strength * 60));
  if (delta === 0) delta = 0;
  return {delta, polar: null, dayLengthH: h};
}

function parseHm(text) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(text ?? '').trim());
  if (!m) throw new Error(`invalid time: ${text}`);
  const h = +m[1];
  const min = +m[2];
  if (h > 23 || min > 59) throw new Error(`invalid time: ${text}`);
  return h * 60 + min;
}

export function plan(date, time, lat, lon, tz, strength = 0.25, cap = 60) {
  const start = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(start)) throw new Error(`invalid date: ${date}`);
  const targetEpoch = start + parseHm(time) * 60000;
  const pure = solveSolar(targetEpoch, lon);
  const model = latitudeModel(pure, lat, strength, cap);
  const adjusted = model.delta == null ? null : solveSolar(targetEpoch + model.delta * 60000, lon);
  return {pure, adjusted, model, date, time, tz};
}

const dtfCache = new Map();
function dtf(tz, kind) {
  const key = kind + '|' + tz;
  let f = dtfCache.get(key);
  if (!f) {
    f = kind === 'date'
      ? new Intl.DateTimeFormat('en-US', {timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit'})
      : new Intl.DateTimeFormat('en-US', {timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'});
    dtfCache.set(key, f);
  }
  return f;
}

function parts(fmt, ms) {
  const out = {};
  for (const {type, value} of fmt.formatToParts(ms)) out[type] = value;
  return out;
}

export function tzOffset(ms, tz) {
  const p = parts(dtf(tz, 'datetime'), ms);
  const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((asUTC - ms) / 60000);
}

export function dateAt(ms, tz) {
  const p = parts(dtf(tz, 'date'), ms);
  return `${p.year}-${p.month}-${p.day}`;
}

export function dayWindow(ms, lat, lon) {
  const {decl, eot} = sun(ms);
  const h = dayLengthHours(lat, decl);
  if (h == null) {
    const polar = decl * lat > 0 ? 'day' : 'night';
    return {rise: null, set: null, lengthH: polar === 'day' ? 24 : 0, polar};
  }
  const halfHours = h / 2;
  const solarEpoch = ms + (4 * lon + eot) * 60000;
  const dayStart = Math.floor(solarEpoch / DAY) * DAY;
  const rise = solveSolar(dayStart + (12 - halfHours) * 3600000, lon);
  const set = solveSolar(dayStart + (12 + halfHours) * 3600000, lon);
  return {rise, set, lengthH: h, polar: null};
}
