import type { RequestHandler } from 'express'
import type { ZodType } from 'zod'

const validate =
  (source: 'body' | 'params' | 'query') =>
  (schema: ZodType): RequestHandler =>
  (req, res, next) => {
      console.log(req[source])
    const result = schema.safeParse(req[source])
    if (!result.success) {
      res.status(400).json({
        error: 'Validation failed',
        details: {
          [source]: result.error.issues.map((issue) =>
            issue.path.length
              ? `${issue.path.join('.')}: ${issue.message}`
              : issue.message,
          ),
        },
      })
      return
    }
    res.locals[source] = result.data
    next()
  }

export const validateBody = validate('body')
export const validateParams = validate('params')
export const validateQuery = validate('query')
