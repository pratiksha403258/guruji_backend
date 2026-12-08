import { verifyAccessToken } from '../utils/jwt.js';
import { ApiError } from '../utils/ApiError.js';
import { User } from '../models/User.model.js';

export const authenticate = async (req, _res, next) => {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw ApiError.unauthorized('Missing access token');

    const decoded = verifyAccessToken(token);
    const user = await User.findById(decoded.sub).lean();
    if (!user || !user.is_active) throw ApiError.unauthorized('User not found');

    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError')
      return next(ApiError.unauthorized('Access token expired'));
    if (err.name === 'JsonWebTokenError')
      return next(ApiError.unauthorized('Invalid access token'));
    next(err);
  }
};