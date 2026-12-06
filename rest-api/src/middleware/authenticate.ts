import type { RequestHandler } from 'express'
import createError from 'http-errors'
import jwt, { type JwtPayload } from 'jsonwebtoken'

declare global {
  namespace Express {
    interface Request {
      user?: { sub: number }
    }
  }
}

export const authenticate: RequestHandler = (req, _res, next) => {
  const [scheme, headerToken] = req.headers.authorization?.split(' ') ?? []
  const token = scheme === 'Bearer' ? headerToken : req.cookies?.accessToken
  if (!token) {
    throw createError(401, 'Unauthorized')
  }

  let payload: JwtPayload
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET!) as JwtPayload
  } catch {
    throw createError(401, 'Invalid or expired token')
  }
  if (payload.type !== 'access') {
    throw createError(401, 'Invalid or expired token')
  }

  req.user = { sub: Number(payload.sub) }
  next()
}
