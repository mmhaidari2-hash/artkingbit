import { NextFunction, Request, Response } from 'express';
import { ZodType } from 'zod';

type Sources = {
  body?: ZodType;
  query?: ZodType;
};

function detailsOf(error: { issues: { path: PropertyKey[]; message: string }[] }) {
  return error.issues.map((issue) => ({
    path: issue.path.map(String).join('.') || '(root)',
    message: issue.message
  }));
}

/**
 * Parses the request with Zod and replaces body/query with the typed result.
 * Invalid input becomes a 400 with field-level details, not a 500 from the DB.
 */
export function validate(schemas: Sources) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (schemas.body) {
      const parsed = schemas.body.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid request', details: detailsOf(parsed.error) });
      }
      req.body = parsed.data;
    }

    if (schemas.query) {
      const parsed = schemas.query.safeParse(req.query);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid request', details: detailsOf(parsed.error) });
      }
      req.query = parsed.data as Request['query'];
    }

    return next();
  };
}
