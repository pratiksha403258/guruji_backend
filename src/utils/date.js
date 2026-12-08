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
