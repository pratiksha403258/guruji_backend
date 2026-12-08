import { Setting } from '../models/Setting.model.js';

export async function getSettings() {
  return Setting.findOneAndUpdate(
    { key: 'global' },
    { $setOnInsert: { key: 'global' } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  ).lean();
}

export async function updateSettings(patch) {
  const set = {};
  for (const k of ['is_subscription_enabled', 'free_trial_days', 'convenience_fee', 'advance_token', 'plans']) {
    if (patch[k] !== undefined) set[k] = patch[k];
  }
  await getSettings(); // make sure the document exists
  return Setting.findOneAndUpdate({ key: 'global' }, { $set: set }, { new: true, runValidators: true }).lean();
}

export const publicConfig = (s) => ({
  is_subscription_enabled: s.is_subscription_enabled,
  free_trial_days: s.free_trial_days,
  convenience_fee: s.convenience_fee,
  advance_token: s.advance_token,
  plans: s.plans,
});

/**
 * Extra filter for search/booking: when the subscription switch is OFF every verified Guruji is listed.
 * When ON, a Guruji needs a running free trial or an active paid plan.
 */
export function listingFilter(settings, now = new Date()) {
  if (!settings.is_subscription_enabled) return {};
  return {
    $or: [{ trial_ends_at: { $gt: now } }, { subscription_expires_at: { $gt: now } }],
  };
}
