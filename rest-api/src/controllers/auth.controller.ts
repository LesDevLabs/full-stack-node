import { randomUUID } from 'node:crypto'
import bcrypt from 'bcrypt'
import type { RequestHandler } from 'express'
import createError from 'http-errors'
import jwt from 'jsonwebtoken'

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

const issueTokens = async (userId: number) => {
  const secret = process.env.JWT_SECRET!
  const accessToken = jwt.sign({ sub: userId }, secret, { expiresIn: '15m' })
  const refreshToken = jwt.sign({ sub: userId, jti: randomUUID() }, secret, {
    expiresIn: '7d',
  })
  await prisma.refreshToken.create({ data: { token: refreshToken, userId } })
  return { accessToken, refreshToken }
}

export const register: RequestHandler = async (req, res) => {
  const { username, email, password, name } = res.locals.body as RegisterInput

  const existing = await prisma.user.findFirst({
    where: { OR: [{ username }, { email }] },
  })
  if (existing) {
    throw createError(409, 'Username or email already taken')
  }

  const user = await prisma.user.create({
    data: { username, email, name, password: await bcrypt.hash(password, 10) },
    select: publicUserSelect,
  })

  req.log.info({ userId: user.id }, 'User registered')

  res.status(201).json({ user, ...(await issueTokens(user.id)) })
}

export const login: RequestHandler = async (req, res) => {
  const { username, password } = res.locals.body as LoginInput

  const user = await prisma.user.findUnique({ where: { username } })
  if (!user || !(await bcrypt.compare(password, user.password))) {
    throw createError(401, 'Invalid credentials')
  }

  req.log.info({ userId: user.id }, 'User logged in')

  await prisma.refreshToken.deleteMany({ where: { userId: user.id } })
  res.json({
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      name: user.name,
    },
    ...(await issueTokens(user.id)),
  })
}

export const refresh: RequestHandler = async (_req, res) => {
  const { refreshToken } = res.locals.body as RefreshInput

  try {
    jwt.verify(refreshToken, process.env.JWT_SECRET!)
  } catch {
    throw createError(401, 'Invalid refresh token')
  }

  const stored = await prisma.refreshToken.findUnique({
    where: { token: refreshToken },
  })
  if (!stored) {
    throw createError(401, 'Invalid refresh token')
  }

  await prisma.refreshToken.delete({ where: { id: stored.id } })
  res.json(await issueTokens(stored.userId))
}

export const logout: RequestHandler = async (req, res) => {
  await prisma.refreshToken.deleteMany({ where: { userId: req.user!.sub } })
  res.status(204).end()
}

export const me: RequestHandler = async (req, res) => {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: req.user!.sub },
    select: { ...publicUserSelect, createdAt: true },
  })
  res.json(user)
}
