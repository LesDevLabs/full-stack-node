import type { RequestHandler, Response } from 'express'
import { randomUUID } from 'node:crypto'
import bcrypt from 'bcrypt'
import createError from 'http-errors'
import jwt, { type JwtPayload } from 'jsonwebtoken'

import prisma from '../../prisma/client.ts'
import type {
  LoginInput,
  RefreshInput,
  RegisterInput,
} from '../validators/auth.validator.ts'

export const publicUserSelect = {
  id: true,
  username: true,
  email: true,
  name: true,
}

export const createAccessToken = (userId: number) =>
  jwt.sign({ sub: String(userId), type: 'access' }, process.env.JWT_SECRET!, {
    expiresIn: '15m',
  })

const createRefreshToken = async (userId: number) => {
  const token = jwt.sign(
    { sub: String(userId), type: 'refresh', jti: randomUUID() },
    process.env.JWT_SECRET!,
    { expiresIn: '7d' },
  )
  await prisma.refreshToken.create({ data: { token, userId } })
  return token
}

const issueTokens = async (userId: number) => ({
  accessToken: createAccessToken(userId),
  refreshToken: await createRefreshToken(userId),
})

const cookieBase = { httpOnly: true, secure: true, sameSite: 'lax' } as const
const refreshCookie = { ...cookieBase, path: '/auth/refresh' }

const setAuthCookies = (res: Response, tokens: { accessToken: string; refreshToken: string }) => {
  res.cookie('accessToken', tokens.accessToken, { ...cookieBase, maxAge: 15 * 60 * 1000 })
  res.cookie('refreshToken', tokens.refreshToken, { ...refreshCookie, maxAge: 7 * 24 * 60 * 60 * 1000 })
}

export const register: RequestHandler = async (req, res) => {
  const { username, email, password, name, bio } = res.locals.body as RegisterInput

  const existing = await prisma.user.findFirst({
    where: { OR: [{ username }, { email }] },
  })
  if (existing) {
    throw createError(409, 'Username or email already taken')
  }

  const user = await prisma.user.create({
    data: { username, email, name, bio, password: await bcrypt.hash(password, 10) },
    select: publicUserSelect,
  })

  req.log.info({ userId: user.id }, 'User registered')

  const tokens = await issueTokens(user.id)
  setAuthCookies(res, tokens)

  res.status(201).json({ user, ...tokens})
}

export const login: RequestHandler = async (req, res) => {
  const { username, password } = res.locals.body as LoginInput

  const user = await prisma.user.findUnique({ where: { username } })
  if (!user || !(await bcrypt.compare(password, user.password))) {
    throw createError(401, 'Invalid credentials')
  }

  req.log.info({ userId: user.id }, 'User logged in')

  await prisma.refreshToken.deleteMany({ where: { userId: user.id } })
  const tokens = await issueTokens(user.id)
  setAuthCookies(res, tokens)

  res.json({
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      name: user.name,
    },
    ...tokens,
  })
}

export const refresh: RequestHandler = async (req, res) => {
  const refreshToken: string | undefined =
    req.cookies.refreshToken ?? (res.locals.body as RefreshInput).refreshToken
 
  if (!refreshToken) throw createError(401, 'Invalid refresh token')

  let payload: JwtPayload
  try {
    payload = jwt.verify(refreshToken, process.env.JWT_SECRET!) as JwtPayload
  } catch {
    throw createError(401, 'Invalid refresh token')
  }

  const { count } = await prisma.refreshToken.deleteMany({
    where: { token: refreshToken },
  })
  if (count === 0) {
    throw createError(401, 'Invalid refresh token')
  }
  const tokens = await issueTokens(Number(payload.sub))
  setAuthCookies(res, tokens)

  res.json(tokens)
}

export const logout: RequestHandler = async (req, res) => {
  await prisma.refreshToken.deleteMany({ where: { userId: req.user!.sub } })
  res.clearCookie('accessToken', cookieBase)
  res.clearCookie('refreshToken', refreshCookie)
  res.status(204).end()
}

export const me: RequestHandler = async (req, res) => {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: req.user!.sub },
    select: { ...publicUserSelect, createdAt: true, bio: true },
  })
  res.json(user)
}
