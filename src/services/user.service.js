// import { User } from '../models/User.model.js';
// import { publicUser, computeProfileCompletion } from './auth.service.js';

// export async function updateMe(userId, patch) {
//   const user = await User.findByIdAndUpdate(userId, { $set: patch }, { new: true, runValidators: true });
//   return { ...publicUser(user), profile_completion: computeProfileCompletion(user) };
// }


// src/services/user.service.js
import { User } from '../models/User.model.js';
import { publicUser, computeProfileCompletion } from './auth.service.js';

export async function updateMe(userId, patch) {
  // one phone = one account: stop the previously logged-in account getting pushes on this device
  if (patch.fcm_token) {
    await User.updateMany({ _id: { $ne: userId }, fcm_token: patch.fcm_token }, { $set: { fcm_token: null } });
  }
  const user = await User.findByIdAndUpdate(userId, { $set: patch }, { new: true, runValidators: true });
  return { ...publicUser(user), profile_completion: computeProfileCompletion(user) };
}