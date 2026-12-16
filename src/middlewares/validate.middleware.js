// export const validate = (schema) => (req, res, next) => {
//   const result = schema.safeParse({
//     body: req.body,
//     query: req.query,
//     params: req.params,
//   });
//   if (!result.success) {
//     return res.status(400).json({
//       success: false,
//       message: 'Validation failed',
//       errors: result.error.flatten().fieldErrors,
//     });
//   }
//   // Overwrite with parsed/coerced values
//   req.body = result.data.body ?? req.body;
//   req.query = result.data.query ?? req.query;
//   req.params = result.data.params ?? req.params;
//   next();
// };


export const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse({
    body: req.body,
    query: req.query,
    params: req.params,
  });
  if (!result.success) {
    // Zod's flatten() groups everything under "body" / "query" / "params" and loses the field name.
    // Build { "<field>": [messages] } instead, e.g. { "guruji_id": ["Invalid id"], "address.line": [...] }
    const errors = {};
    for (const issue of result.error.issues) {
      const [section, ...rest] = issue.path;
      const key = rest.length ? rest.join('.') : section || 'request';
      (errors[key] ||= []).push(issue.message);
    }
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors,
    });
  }
  // Overwrite with parsed/coerced values
  req.body = result.data.body ?? req.body;
  req.query = result.data.query ?? req.query;
  req.params = result.data.params ?? req.params;
  next();
};