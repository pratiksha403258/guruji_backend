import { ApiError } from '../utils/ApiError.js';

export const requireRole = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) return next(ApiError.unauthorized());
  if (!allowedRoles.includes(req.user.role))
    return next(ApiError.forbidden('Insufficient role permissions'));
  next();
};