/** Turn what the user typed into a safe regex, so characters like ( * + can never break or abuse a query */
export const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const containsRx = (s) => new RegExp(escapeRegex(s.trim()), 'i'); // "sat" finds "Satyanarayan"
export const exactRx = (s) => new RegExp(`^${escapeRegex(s.trim())}$`, 'i'); // "marathi" = "Marathi"
export const prefixRx = (s) => new RegExp(`^${escapeRegex(s.trim())}`); // pincode "4220" finds "422013"