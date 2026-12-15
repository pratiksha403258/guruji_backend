import { Setting } from '../models/Setting.model.js';
import { Subscription, SUBSCRIPTION_STATUS } from '../models/Subscription.model.js';
import { ApiError } from '../utils/ApiError.js';
import { getSettings, sortPlans, isPlanActive } from './settings.service.js';

const FIELDS = ['name', 'description', 'price', 'duration_days', 'is_featured', 'is_active', 'sort_order'];

const shape = (p, purchases = 0) => ({
  code: p.code,
  name: p.name,
  description: p.description ?? '',
  price: p.price,
  duration_days: p.duration_days,
  is_featured: !!p.is_featured,
  is_active: isPlanActive(p),
  sort_order: p.sort_order ?? 0,
  paid_purchases: purchases, // how many times Gurujis bought it
});

const countFor = (code) => Subscription.countDocuments({ 'plan.code': code, status: SUBSCRIPTION_STATUS.PAID });

/** Every plan, active or not, in the order the app shows them */
export async function listPlans(q) {
  const [settings, counts] = await Promise.all([
    getSettings(),
    Subscription.aggregate([{ $match: { status: SUBSCRIPTION_STATUS.PAID } }, { $group: { _id: '$plan.code', n: { $sum: 1 } } }]),
  ]);
  const by = new Map(counts.map((c) => [c._id, c.n]));
  const plans = sortPlans(settings.plans).map((p) => shape(p, by.get(p.code) ?? 0));
  const term = (q || '').trim().toLowerCase();
  if (!term) return plans;
  return plans.filter((p) => [p.name, p.code, p.description].some((v) => String(v || '').toLowerCase().includes(term)));
}

export async function createPlan(body) {
  await getSettings(); // make sure the settings document exists
  const updated = await Setting.findOneAndUpdate(
    { key: 'global', 'plans.code': { $ne: body.code } }, // atomic: refuses a duplicate code
    { $push: { plans: body } },
    { new: true }
  ).lean();
  if (!updated) throw ApiError.conflict(`A plan with code ${body.code} already exists`);
  return shape(updated.plans.find((p) => p.code === body.code));
}

/** Edits apply to NEW purchases only. Gurujis who already paid keep what they bought. */
export async function updatePlan(code, patch) {
  await getSettings();
  const set = {};
  for (const k of FIELDS) if (patch[k] !== undefined) set[`plans.$.${k}`] = patch[k];
  const updated = await Setting.findOneAndUpdate({ key: 'global', 'plans.code': code }, { $set: set }, { new: true }).lean();
  if (!updated) throw ApiError.notFound('Plan not found');
  return shape(updated.plans.find((p) => p.code === code), await countFor(code));
}

/**
 * Remove a plan from the app. Past purchases are not touched (each keeps its own copy of the plan),
 * and a Guruji who already paid keeps his days. To only hide a plan, set is_active to false instead.
 */
export async function deletePlan(code) {
  await getSettings();
  const updated = await Setting.findOneAndUpdate({ key: 'global', 'plans.code': code }, { $pull: { plans: { code } } }, { new: true });
  if (!updated) throw ApiError.notFound('Plan not found');
}