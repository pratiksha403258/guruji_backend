import { Router } from 'express';
import * as c from '../controllers/master.controller.js';

export const poojaRoutes = Router().get('/', c.poojas);
export const localityRoutes = Router().get('/', c.localities);
export const configRoutes = Router().get('/', c.config);
