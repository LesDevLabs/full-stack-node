import { randomUUID } from 'node:crypto'
import request from 'supertest'

import app from '../app.ts'

export const registerUser = async () => {
  const username = `test_${randomUUID().slice(0, 8)}`
  const password = 'secret123'
  const res = await request(app)
    .post('/auth/register')
    .send({ username, email: `${username}@example.com`, password, name: 'Test' })

  return {
    username,
    password,
    id: res.body.user.id as number,
    accessToken: res.body.accessToken as string,
  }
}

export type TestUser = Awaited<ReturnType<typeof registerUser>>
