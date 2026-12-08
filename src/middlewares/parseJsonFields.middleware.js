/**
 * multipart/form-data sends everything as strings. For fields that are arrays/objects,
 * mobile and web clients may send either a JSON string ('["a","b"]') or repeated fields.
 * This turns them into real arrays/objects BEFORE zod validation.
 */
export const parseJsonFields = (...fields) => (req, _res, next) => {
  for (const f of fields) {
    const v = req.body?.[f];
    if (typeof v === 'string') {
      const trimmed = v.trim();
      if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
        try {
          req.body[f] = JSON.parse(trimmed);
        } catch {
          /* leave as is, zod will report it */
        }
      } else if (trimmed === '') {
        delete req.body[f];
      } else {
        req.body[f] = [trimmed]; // single repeated-field value
      }
    }
  }
  next();
};
