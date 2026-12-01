import type { RequestHandler } from 'express'
import createError from 'http-errors'
import jwt from 'jsonwebtoken'

declare global {
  namespace Express {
    interface Request {
      user?: { sub: number }
    }
  }
}

export const authenticate: RequestHandler = (req, _res, next) => {
  const [scheme, token] = req.headers.authorization?.split(' ') ?? []
  if (scheme !== 'Bearer' || !token) {
    throw createError(401, 'Unauthorized')
  }

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET!) as unknown as {
      sub: number
    }
  } catch {
    throw createError(401, 'Invalid or expired token')
  }
  next()
}
