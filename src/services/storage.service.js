// import fs from 'fs/promises';
// import path from 'path';
// import crypto from 'crypto';
// import { env } from '../config/env.js';
// import { ApiError } from '../utils/ApiError.js';

// /**
//  * Local-disk storage.
//  *   <UPLOAD_DIR>/public/photos/*  -> served at /uploads/photos/*  (profile photos)
//  *   <UPLOAD_DIR>/private/kyc/*    -> NEVER served statically, only via short-lived signed URL
//  * To move to S3/Cloudinary later, only this file has to change.
//  */
// const ROOT = path.resolve(env.UPLOAD_DIR);
// export const PHOTO_DIR = path.join(ROOT, 'public', 'photos');
// export const KYC_DIR = path.join(ROOT, 'private', 'kyc');
// export const PUBLIC_ROOT = path.join(ROOT, 'public');

// const EXT_BY_MIME = {
//   'image/jpeg': 'jpg',
//   'image/png': 'png',
//   'image/webp': 'webp',
//   'application/pdf': 'pdf',
// };

// // Check the real file signature, not just the client-declared mime type
// const MAGIC = {
//   jpg: (b) => b[0] === 0xff && b[1] === 0xd8,
//   png: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
//   webp: (b) => b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP',
//   pdf: (b) => b.slice(0, 4).toString() === '%PDF',
// };

// async function save(dir, file, { imageOnly = false } = {}) {
//   const ext = EXT_BY_MIME[file.mimetype];
//   if (!ext || (imageOnly && ext === 'pdf')) throw ApiError.badRequest('Unsupported file type');
//   if (!MAGIC[ext](file.buffer)) throw ApiError.badRequest('File content does not match its type');
//   await fs.mkdir(dir, { recursive: true });
//   const name = `${crypto.randomUUID()}.${ext}`;
//   await fs.writeFile(path.join(dir, name), file.buffer);
//   return name;
// }

// export const savePhoto = (file) => save(PHOTO_DIR, file, { imageOnly: true });
// export const saveKycFile = (file) => save(KYC_DIR, file);

// export async function removeFile(dir, name) {
//   if (!name) return;
//   await fs.rm(path.join(dir, name), { force: true }).catch(() => {});
// }
// export const removePhoto = (name) => removeFile(PHOTO_DIR, name);
// export const removeKycFile = (name) => removeFile(KYC_DIR, name);

// export const photoUrl = (name) => (name ? `${env.PUBLIC_BASE_URL}/uploads/photos/${name}` : null);






import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { publicBaseUrl } from '../utils/baseUrl.js';

/**
 * Local-disk storage.
 *   <UPLOAD_DIR>/public/photos/*  -> served at /uploads/photos/*  (profile photos)
 *   <UPLOAD_DIR>/private/kyc/*    -> NEVER served statically, only via short-lived signed URL
 * To move to S3/Cloudinary later, only this file has to change.
 */
const ROOT = path.resolve(env.UPLOAD_DIR);
export const PHOTO_DIR = path.join(ROOT, 'public', 'photos');
export const KYC_DIR = path.join(ROOT, 'private', 'kyc');
export const PUBLIC_ROOT = path.join(ROOT, 'public');

const EXT_BY_MIME = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

// Check the real file signature, not just the client-declared mime type
const MAGIC = {
  jpg: (b) => b[0] === 0xff && b[1] === 0xd8,
  png: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  webp: (b) => b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP',
  pdf: (b) => b.slice(0, 4).toString() === '%PDF',
};

async function save(dir, file, { imageOnly = false } = {}) {
  const ext = EXT_BY_MIME[file.mimetype];
  if (!ext || (imageOnly && ext === 'pdf')) throw ApiError.badRequest('Unsupported file type');
  if (!MAGIC[ext](file.buffer)) throw ApiError.badRequest('File content does not match its type');
  await fs.mkdir(dir, { recursive: true });
  const name = `${crypto.randomUUID()}.${ext}`;
  await fs.writeFile(path.join(dir, name), file.buffer);
  return name;
}

export const savePhoto = (file) => save(PHOTO_DIR, file, { imageOnly: true });
export const saveKycFile = (file) => save(KYC_DIR, file);

export async function removeFile(dir, name) {
  if (!name) return;
  await fs.rm(path.join(dir, name), { force: true }).catch(() => {});
}
export const removePhoto = (name) => removeFile(PHOTO_DIR, name);
export const removeKycFile = (name) => removeFile(KYC_DIR, name);

export const photoUrl = (name) => (name ? `${publicBaseUrl()}/uploads/photos/${name}` : null);