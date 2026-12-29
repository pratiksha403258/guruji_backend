// src/services/planReminder.service.js
import { GurujiProfile } from '../models/GurujiProfile.model.js';
import { KYC_STATUS } from '../config/constants.js';
import { getSettings } from './settings.service.js';
import { notify } from './notification.service.js';

const DAY = 86400000;
const REMIND_DAYS = 5;

const hourIST = (d) =>
  Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kolkata' }).format(d));
const dateIST = (d) => d.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' });

/** Reminder 5 days before a plan / free trial ends, and one notice after it ends. Sent once per end date. */
export async function sendPlanReminders(now = new Date()) {
  const hour = hourIST(now);
  if (hour < 9 || hour >= 20) return 0; // no pushes at night

  const { is_subscription_enabled: required } = await getSettings();
  const soon = { $gt: now, $lte: new Date(now.getTime() + REMIND_DAYS * DAY) };
  const ended = { $lte: now, $gt: new Date(now.getTime() - 2 * DAY) };
  const noPaidPlan = { subscription_expires_at: { $not: { $gt: now } } };

  const jobs = [
    {
      type: 'PLAN_EXPIRING', date: 'subscription_expires_at', flag: 'plan_reminder_for', range: soon,
      title: 'Plan ending soon',
      body: (d, n) => `Your plan ends in ${n} day(s), on ${dateIST(d)}. Please renew`,
    },
    {
      type: 'PLAN_EXPIRED', date: 'subscription_expires_at', flag: 'plan_expired_for', range: ended,
      title: 'Plan expired',
      body: () => (required ? 'Your plan has ended. Renew to appear in search again' : 'Your plan has ended'),
    },
  ];

  // the free trial matters only while a subscription is required
  if (required) {
    jobs.push(
      {
        type: 'TRIAL_EXPIRING', date: 'trial_ends_at', flag: 'trial_reminder_for', range: soon, extra: noPaidPlan,
        title: 'Free trial ending soon',
        body: (d, n) => `Your free trial ends in ${n} day(s), on ${dateIST(d)}. Buy a plan to stay listed`,
      },
      {
        type: 'TRIAL_EXPIRED', date: 'trial_ends_at', flag: 'trial_expired_for', range: ended, extra: noPaidPlan,
        title: 'Free trial ended',
        body: () => 'Buy a plan to appear in search again',
      }
    );
  }

  let sent = 0;
  for (const j of jobs) {
    const rows = await GurujiProfile.find({
      kyc_status: KYC_STATUS.VERIFIED,
      [j.date]: j.range,
      ...j.extra,
      $expr: { $ne: [`$${j.flag}`, `$${j.date}`] },
    })
      .select(`user_id ${j.date}`)
      .limit(100)
      .lean();

    for (const p of rows) {
      const end = p[j.date];
      // claim first so two server instances never send the same notice
      const claim = await GurujiProfile.updateOne(
        { _id: p._id, [j.date]: end, [j.flag]: { $ne: end } },
        { $set: { [j.flag]: end } }
      );
      if (!claim.modifiedCount) continue;
      const days = Math.max(1, Math.ceil((end - now) / DAY));
      try {
        await notify(p.user_id, { title: j.title, body: j.body(end, days), data: { type: j.type } });
        sent += 1;
      } catch (err) {
        console.error('[plan-reminder] notify failed', err.message);
      }
    }
  }
  return sent;
}