// import { SLOT_START_HOUR_IST } from '../config/constants.js';

// const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

// /** Today's date in IST as YYYY-MM-DD */
// export const todayIST = () => new Date(Date.now() + IST_OFFSET_MS).toISOString().slice(0, 10);

// /** Add days to a YYYY-MM-DD string */
// export const addDays = (dateStr, days) => {
//   const d = new Date(`${dateStr}T00:00:00Z`);
//   d.setUTCDate(d.getUTCDate() + days);
//   return d.toISOString().slice(0, 10);
// };

// export const isValidDateStr = (s) => {
//   if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
//   const d = new Date(`${s}T00:00:00Z`);
//   return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
// };

// /** Real UTC instant at which a booking slot starts (IST based) */
// export const slotStartAt = (dateStr, slot) => {
//   const hour = String(SLOT_START_HOUR_IST[slot]).padStart(2, '0');
//   return new Date(`${dateStr}T${hour}:00:00+05:30`);
// };

// export const monthRange = (monthStr) => {
//   const start = `${monthStr}-01`;
//   const [y, m] = monthStr.split('-').map(Number);
//   const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
//   return { start, endExclusive: next };
// };



import { SLOT_START_HOUR_IST } from '../config/constants.js';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** Today's date in IST as YYYY-MM-DD */
export const todayIST = () => new Date(Date.now() + IST_OFFSET_MS).toISOString().slice(0, 10);

/** Add days to a YYYY-MM-DD string */
export const addDays = (dateStr, days) => {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export const isValidDateStr = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

/** Real UTC instant at which a booking slot starts (IST based) */
export const slotStartAt = (dateStr, slot) => {
  const hour = String(SLOT_START_HOUR_IST[slot]).padStart(2, '0');
  return new Date(`${dateStr}T${hour}:00:00+05:30`);
};

export const monthRange = (monthStr) => {
  const start = `${monthStr}-01`;
  const [y, m] = monthStr.split('-').map(Number);
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
  return { start, endExclusive: next };
};

/** Indian display format for a booking date: 2026-12-31 -> 31-12-2026 (the stored value stays YYYY-MM-DD) */
export const formatDateIN = (dateStr) => (typeof dateStr === 'string' && isValidDateStr(dateStr) ? dateStr.split('-').reverse().join('-') : dateStr);

/** Indian display format for a timestamp, in IST: 31-12-2026, 05:30 PM */
export const formatDateTimeIN = (value) => {
  if (!value) return value;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true,
    }).formatToParts(d).map((x) => [x.type, x.value])
  );
  return `${p.day}-${p.month}-${p.year}, ${p.hour}:${p.minute} ${p.dayPeriod.toUpperCase()}`;
};

// ------------------------------------------------------------------ Indian dates in API responses
// Set DATE_FORMAT=ISO in .env to switch the whole API back to YYYY-MM-DD without touching code.
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const useIndianDates = () => process.env.DATE_FORMAT !== 'ISO';
const isPlainObject = (v) => v !== null && typeof v === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(v));

/**
 * Walks a response and turns every "date": "2026-12-31" into "date": "31-12-2026".
 * The original stays available next to it as "date_iso" for apps that need to parse it.
 * Timestamps (created_at, confirmed_at, ...) and ids are left exactly as they are.
 */
export function indianDates(value) {
  if (!useIndianDates()) return value;
  if (Array.isArray(value)) return value.map(indianDates);
  if (!isPlainObject(value)) return value;
  const out = {};
  for (const [key, v] of Object.entries(value)) {
    if (key === 'date' && typeof v === 'string' && ISO_DATE.test(v)) {
      out.date = v.split('-').reverse().join('-');
      out.date_iso = v;
    } else {
      out[key] = indianDates(v);
    }
  }
  return out;
}

/** Same idea for notification text: "booking on 2026-12-31" -> "booking on 31-12-2026" */
export const indianDatesInText = (text) =>
  typeof text === 'string' && useIndianDates() ? text.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, '$3-$2-$1') : text;