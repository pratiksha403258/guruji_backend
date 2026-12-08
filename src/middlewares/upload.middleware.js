import multer from 'multer';
import { ApiError } from '../utils/ApiError.js';

const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 4 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED.has(file.mimetype)) return cb(ApiError.badRequest('Only JPG, PNG, WEBP or PDF files are allowed'));
    cb(null, true);
  },
});

export const uploadProfilePhoto = upload.single('photo');
export const uploadKycDocs = upload.fields([
  { name: 'aadhaar', maxCount: 1 },
  { name: 'certificates', maxCount: 3 },
]);
