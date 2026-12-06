import { randomUUID } from 'node:crypto'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import app from '../app.ts'
import prisma from '../prisma/client.ts'
import { createAccessToken } from '../src/controllers/auth.controller.ts'
import { registerUser, type TestUser } from './helpers.ts'

let user: TestUser

beforeAll(async () => {
  user = await registerUser()
})

afterAll(() => prisma.$disconnect())

describe('createAccessToken', () => {
  it('creates access token with string sub and access type', () => {
    const userId = 5
    const token = createAccessToken(userId)

    const payload = jwt.verify(token, process.env.JWT_SECRET!)

    expect(typeof token).toBe('string')
    expect(payload).toHaveProperty('sub', String(userId))
    expect(payload).toHaveProperty('type', 'access')
  })
})

describe('POST /auth/register', () => {
  it('returns 201 and user without password for valid data', async () => {
    const username = `test_${randomUUID().slice(0, 8)}`
    const res = await request(app)
      .post('/auth/register')
      .send({ username, email: `${username}@example.com`, password: 'secret123', name: 'Test' })

    expect(res.status).toBe(201)
    expect(res.body.user).toMatchObject({ username, name: 'Test' })
    expect(res.body.user).not.toHaveProperty('password')
    expect(res.body.accessToken).toEqual(expect.any(String))
  })

  it('returns 400 for invalid body', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ username: 'ab', email: 'not-an-email', password: '1' })

    expect(res.status).toBe(400)
    expect(res.body.error).toBe('Validation failed')
  })
})

describe('POST /auth/login', () => {
  it('returns 401 for wrong password', async () => {
    const res = await request(app)
      .post('/auth/login')
      .send({ username: user.username, password: 'wrong-password' })

    expect(res.status).toBe(401)
    expect(res.body.error).toBe('Invalid credentials')
  })

  it('returns 200 and tokens for correct password', async () => {
    const res = await request(app)
      .post('/auth/login')
      .send({ username: user.username, password: user.password })

    expect(res.status).toBe(200)
    expect(res.body.accessToken).toEqual(expect.any(String))
    expect(res.body.refreshToken).toEqual(expect.any(String))
  })
})

describe('POST /auth/refresh', () => {
  it('rotates refresh token and rejects the old one', async () => {
    const login = await request(app)
      .post('/auth/login')
      .send({ username: user.username, password: user.password })
    const oldToken = login.body.refreshToken

    const rotated = await request(app).post('/auth/refresh').send({ refreshToken: oldToken })
    expect(rotated.status).toBe(200)
    expect(rotated.body.refreshToken).not.toBe(oldToken)

    const reused = await request(app).post('/auth/refresh').send({ refreshToken: oldToken })
    expect(reused.status).toBe(401)
  })
})

describe('authenticate middleware', () => {
  it('returns 401 without Authorization header', async () => {
    const res = await request(app).get('/auth/me')

    expect(res.status).toBe(401)
    expect(res.body.error).toBe('Unauthorized')
  })

  it('returns 401 for expired token', async () => {
    const exp = Math.floor(Date.now() / 1000) - 60
    const token = jwt.sign({ sub: String(user.id), type: 'access', exp }, process.env.JWT_SECRET!)
    const res = await request(app).get('/auth/me').auth(token, { type: 'bearer' })

    expect(res.status).toBe(401)
    expect(res.body.error).toBe('Invalid or expired token')
  })

  it('returns 401 for token signed with another secret', async () => {
    const token = jwt.sign({ sub: String(user.id), type: 'access' }, 'another-secret')
    const res = await request(app).get('/auth/me').auth(token, { type: 'bearer' })

    expect(res.status).toBe(401)
    expect(res.body.error).toBe('Invalid or expired token')
  })

  it('returns 401 for refresh token used as access token', async () => {
    const login = await request(app)
      .post('/auth/login')
      .send({ username: user.username, password: user.password })
    const res = await request(app)
      .get('/auth/me')
      .auth(login.body.refreshToken, { type: 'bearer' })

    expect(res.status).toBe(401)
  })

  it('returns current user for valid token', async () => {
    const res = await request(app).get('/auth/me').auth(user.accessToken, { type: 'bearer' })

    expect(res.status).toBe(200)
    expect(res.body.username).toBe(user.username)
  })
})

describe('security middleware', () => {
  it('sets helmet headers and rejects disallowed origin with 403', async () => {
    const res = await request(app)
      .get('/announcements')
      .set('Origin', 'http://evil.example')

    expect(res.status).toBe(403)
    expect(res.headers['x-content-type-options']).toBe('nosniff')
    expect(res.headers['x-powered-by']).toBeUndefined()
  })
})
