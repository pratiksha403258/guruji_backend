// import { Router } from 'express';
// import * as c from '../controllers/master.controller.js';

// export const poojaRoutes = Router().get('/', c.poojas);
// export const localityRoutes = Router().get('/', c.localities);
// export const configRoutes = Router().get('/', c.config);



import { Router } from 'express';
import * as c from '../controllers/master.controller.js';
import { validate } from '../middlewares/validate.middleware.js';
import { poojaFilterSchema, localityFilterSchema } from '../validators/search.validator.js';

export const poojaRoutes = Router().get('/', validate(poojaFilterSchema), c.poojas);
export const localityRoutes = Router().get('/', validate(localityFilterSchema), c.localities);
export const configRoutes = Router().get('/', c.config);