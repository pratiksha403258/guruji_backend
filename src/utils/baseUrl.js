import { AsyncLocalStorage } from 'node:async_hooks';
import { env } from '../config/env.js';

/**
 * Public address used inside links we return (profile photos, signed KYC links).
 *  1. PUBLIC_BASE_URL from .env, if you set it (recommended in production)
 *  2. otherwise the address the client actually called, e.g. http://192.168.1.57:2004
 * So on a LAN / new IP nothing has to be configured and links never say "localhost" by mistake.
 */
const als = new AsyncLocalStorage();

export const baseUrlMiddleware = (req, _res, next) => {
  const host = req.get('host');
  als.run({ baseUrl: host ? `${req.protocol}://${host}` : null }, next);
};

export const publicBaseUrl = () =>
  (env.PUBLIC_BASE_URL || als.getStore()?.baseUrl || `http://localhost:${env.PORT}`).replace(/\/+$/, '');