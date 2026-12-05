import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { afterAll, describe, expect, it } from 'vitest'

import app from '../app.ts'
import prisma from '../prisma/client.ts'

const username = `test_${randomUUID().slice(0, 8)}`
const password = 'secret123'

afterAll(async () => {
  await prisma.refreshToken.deleteMany({ where: { user: { username } } })
  await prisma.user.deleteMany({ where: { username } })
  await prisma.$disconnect()
})

describe('POST /auth/register', () => {
  it('returns 201 and user without password for valid data', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ username, email: `${username}@example.com`, password, name: 'Test' })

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
      .send({ username, password: 'wrong-password' })

    expect(res.status).toBe(401)
    expect(res.body.error).toBe('Invalid credentials')
  })

  it('returns 200 and tokens for correct password', async () => {
    const res = await request(app).post('/auth/login').send({ username, password })

    expect(res.status).toBe(200)
    expect(res.body.accessToken).toEqual(expect.any(String))
    expect(res.body.refreshToken).toEqual(expect.any(String))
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
