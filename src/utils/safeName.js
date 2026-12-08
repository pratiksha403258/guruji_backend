// Names we generate are always <uuid>.<ext>; anything else is rejected (path traversal guard)
export const SAFE_FILE_NAME = /^[a-f0-9-]{36}\.(jpg|jpeg|png|webp|pdf)$/;
