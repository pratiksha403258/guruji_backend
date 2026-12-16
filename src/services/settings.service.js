// import { Setting } from '../models/Setting.model.js';

// export async function getSettings() {
//   return Setting.findOneAndUpdate(
//     { key: 'global' },
//     { $setOnInsert: { key: 'global' } },
//     { new: true, upsert: true, setDefaultsOnInsert: true }
//   ).lean();
// }

// export async function updateSettings(patch) {
//   const set = {};
//   for (const k of ['is_subscription_enabled', 'free_trial_days', 'convenience_fee', 'advance_token', 'plans']) {
//     if (patch[k] !== undefined) set[k] = patch[k];
//   }
//   await getSettings(); // make sure the document exists
//   return Setting.findOneAndUpdate({ key: 'global' }, { $set: set }, { new: true, runValidators: true }).lean();
// }

// export const publicConfig = (s) => ({
//   is_subscription_enabled: s.is_subscription_enabled,
//   free_trial_days: s.free_trial_days,
//   convenience_fee: s.convenience_fee,
//   advance_token: s.advance_token,
//   plans: s.plans,
// });

// /**
//  * Extra filter for search/booking: when the subscription switch is OFF every verified Guruji is listed.
//  * When ON, a Guruji needs a running free trial or an active paid plan.
//  */
// export function listingFilter(settings, now = new Date()) {
//   if (!settings.is_subscription_enabled) return {};
//   return {
//     $or: [{ trial_ends_at: { $gt: now } }, { subscription_expires_at: { $gt: now } }],
//   };
// }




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
  // plans are managed through /admin/plans, not here
  for (const k of ['is_subscription_enabled', 'free_trial_days', 'convenience_fee', 'advance_token']) {
    if (patch[k] !== undefined) set[k] = patch[k];
  }
  await getSettings(); // make sure the document exists
  return Setting.findOneAndUpdate({ key: 'global' }, { $set: set }, { new: true, runValidators: true }).lean();
}

// ---- plans (stored inside the settings document)
// plans saved before is_active existed have no value: they count as active
export const isPlanActive = (p) => p.is_active !== false;
export const sortPlans = (plans = []) =>
  [...plans].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.price - b.price);
/** Only what the apps need to show a plan */
export const publicPlan = (p) => ({
  code: p.code,
  name: p.name,
  description: p.description ?? '',
  price: p.price,
  duration_days: p.duration_days,
  is_featured: !!p.is_featured,
});
/** Plans a Guruji can see and buy right now, in display order */
export const activePlans = (settings) => sortPlans(settings.plans).filter(isPlanActive).map(publicPlan);

export const publicConfig = (s) => ({
  is_subscription_enabled: s.is_subscription_enabled,
  free_trial_days: s.free_trial_days,
  convenience_fee: s.convenience_fee,
  advance_token: s.advance_token,
  plans: activePlans(s),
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