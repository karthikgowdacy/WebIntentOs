import { AppError } from '../utils/errors.js';

export function validateBody(schema) {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const details = parsed.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`);
      return next(new AppError(details[0] || 'Invalid request payload', 400, 'VALIDATION_ERROR', details));
    }
    req.body = parsed.data;
    return next();
  };
}
