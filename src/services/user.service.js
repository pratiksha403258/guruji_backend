import { User } from '../models/User.model.js';
import { publicUser, computeProfileCompletion } from './auth.service.js';

export async function updateMe(userId, patch) {
  const user = await User.findByIdAndUpdate(userId, { $set: patch }, { new: true, runValidators: true });
  return { ...publicUser(user), profile_completion: computeProfileCompletion(user) };
}
