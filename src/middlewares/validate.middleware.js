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
  // The app often sends unselected filters as empty strings (?pooja_id=&sort=&min_rating=). Treat them as "not sent".
  const cleanQuery = Object.fromEntries(Object.entries(req.query || {}).filter(([, v]) => v !== ''));

  const result = schema.safeParse({
    body: req.body,
    query: cleanQuery,
    params: req.params,
  });
  if (!result.success) {
    // Build { "<field>": [messages] } so the app can see WHICH field failed,
    // e.g. { "pooja_id": ["Invalid id"], "address.line": ["Enter the full address"] }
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