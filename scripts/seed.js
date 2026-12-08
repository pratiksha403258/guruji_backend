/**
 * npm run seed
 * Safe to run many times: it only inserts what is missing.
 *  - global settings
 *  - first ADMIN user (ADMIN_PHONE)
 *  - starter localities and poojas (edit them later from the admin panel)
 */
import { connectDB, disconnectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.model.js';
import { Pooja } from '../src/models/Pooja.model.js';
import { Locality } from '../src/models/Locality.model.js';
import { getSettings } from '../src/services/settings.service.js';
import { normalizePhone } from '../src/utils/phone.js';
import { ROLES } from '../src/config/constants.js';

const localities = [
  ['Panchavati', 'पंचवटी', '422003'],
  ['Gangapur Road', 'गंगापूर रोड', '422013'],
  ['College Road', 'कॉलेज रोड', '422005'],
  ['Indira Nagar', 'इंदिरा नगर', '422009'],
  ['Nashik Road', 'नाशिक रोड', '422101'],
  ['Mhasrul', 'म्हसरूळ', '422004'],
  ['Pathardi Phata', 'पाथर्डी फाटा', '422010'],
  ['Trimbakeshwar', 'त्र्यंबकेश्वर', '422212'],
];

const item = (en, mr, qty = '') => ({ name: { en, mr }, qty });
const common = [
  item('Haldi', 'हळद', '50 g'),
  item('Kumkum', 'कुंकू', '50 g'),
  item('Akshata (rice)', 'अक्षता', '250 g'),
  item('Camphor', 'कापूर', '1 packet'),
  item('Incense sticks', 'उदबत्ती', '1 packet'),
  item('Flowers and garland', 'फुले व हार', '1 set'),
  item('Betel leaves and nuts', 'विड्याची पाने व सुपारी', '11 each'),
];

const poojas = [
  ['Satyanarayan Pooja', 'सत्यनारायण पूजा', 'Family'],
  ['Griha Pravesh', 'गृहप्रवेश', 'Home'],
  ['Vastu Shanti', 'वास्तुशांती', 'Home'],
  ['Rudrabhishek', 'रुद्राभिषेक', 'Shiva'],
  ['Kaal Sarp Dosh Shanti', 'कालसर्प दोष शांती', 'Dosh'],
  ['Ganpati Sthapana', 'गणपती स्थापना', 'Festival'],
  ['Laxmi Pujan', 'लक्ष्मीपूजन', 'Festival'],
  ['Mundan (Jaavan)', 'जावळ', 'Sanskar'],
  ['Shraddha', 'श्राद्ध', 'Ancestral'],
];

await connectDB();

await getSettings(); // creates defaults on first run

for (const [en, mr, pincode] of localities) {
  await Locality.updateOne({ 'name.en': en }, { $setOnInsert: { name: { en, mr }, pincode, is_active: true } }, { upsert: true });
}
for (const [en, mr, category] of poojas) {
  await Pooja.updateOne(
    { 'name.en': en },
    { $setOnInsert: { name: { en, mr }, category, samagri_items: common, is_active: true } },
    { upsert: true }
  );
}

const phone = normalizePhone(env.ADMIN_PHONE);
if (phone) {
  const existing = await User.findOne({ phone });
  if (!existing) {
    await User.create({ phone, role: ROLES.ADMIN, full_name: 'Admin' });
    console.log(`Admin created: ${phone}`);
  } else if (existing.role !== ROLES.ADMIN) {
    console.warn(`${phone} is already registered as ${existing.role}, choose a different ADMIN_PHONE`);
  }
} else {
  console.warn('ADMIN_PHONE not set or invalid: no admin created');
}

console.log(`Seed finished: ${await Locality.countDocuments()} localities, ${await Pooja.countDocuments()} poojas`);
await disconnectDB();
