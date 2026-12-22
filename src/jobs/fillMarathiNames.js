import { User } from '../models/User.model.js';
import { toMarathi } from '../utils/transliterate.js';

// Adds Marathi names for existing users (and retries any that failed)
export async function fillMarathiNames() {
  if (!process.env.AZURE_TRANSLATOR_KEY) return console.warn('AZURE_TRANSLATOR_KEY missing: Marathi names skipped');
  const users = User.find({ full_name: { $nin: [null, ''] }, full_name_mr: { $in: [null, ''] } })
    .select('full_name')
    .cursor();
  for await (const user of users) {
    const mr = await toMarathi(user.full_name);
    if (mr) await User.collection.updateOne({ _id: user._id }, { $set: { full_name_mr: mr } });
  }
}

export function startMarathiNamesJob() {
  const run = () => fillMarathiNames().catch((err) => console.error('Marathi names job:', err.message));
  run();
  setInterval(run, 60 * 60 * 1000).unref();
}
