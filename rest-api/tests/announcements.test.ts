import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import app from '../app.ts'
import prisma from '../prisma/client.ts'
import { uploadImage } from '../src/cloudinary.ts'
import { registerUser, type TestUser } from './helpers.ts'

const missingId = 2147483647

let owner: TestUser
let stranger: TestUser
let announcementId: number

beforeAll(async () => {
  owner = await registerUser()
  stranger = await registerUser()
  const announcement = await prisma.announcement.create({
    data: {
      title: 'Test bike',
      description: 'Bike in good condition',
      price: 100,
      category: 'sale',
      userId: owner.id,
    },
  })
  announcementId = announcement.id
})

afterAll(() => prisma.$disconnect())

describe('POST /announcements', () => {
  it('returns 201 with uploaded image url', async () => {
    const imageUrl = 'https://res.cloudinary.com/test/image.png'
    vi.mocked(uploadImage).mockResolvedValueOnce(imageUrl)

    const res = await request(app)
      .post('/announcements')
      .auth(owner.accessToken, { type: 'bearer' })
      .field('title', 'Test bike')
      .field('description', 'Bike in good condition')
      .field('price', '100')
      .field('category', 'sale')
      .attach('image', Buffer.from('fake'), { filename: 'bike.png', contentType: 'image/png' })

    expect(res.status).toBe(201)
    expect(res.body.imageUrl).toBe(imageUrl)
    expect(res.body.user.id).toBe(owner.id)
  })
})

describe('PATCH /announcements/:id', () => {
  it('returns 403 for non-owner', async () => {
    const res = await request(app)
      .patch(`/announcements/${announcementId}`)
      .auth(stranger.accessToken, { type: 'bearer' })
      .send({ title: 'Updated title' })

    expect(res.status).toBe(403)
  })

  it('returns 404 for missing announcement', async () => {
    const res = await request(app)
      .patch(`/announcements/${missingId}`)
      .auth(owner.accessToken, { type: 'bearer' })
      .send({ title: 'Updated title' })

    expect(res.status).toBe(404)
  })
})

describe('DELETE /announcements/:id', () => {
  it('returns 403 for non-owner', async () => {
    const res = await request(app)
      .delete(`/announcements/${announcementId}`)
      .auth(stranger.accessToken, { type: 'bearer' })

    expect(res.status).toBe(403)
  })

  it('returns 404 for missing announcement', async () => {
    const res = await request(app)
      .delete(`/announcements/${missingId}`)
      .auth(owner.accessToken, { type: 'bearer' })

    expect(res.status).toBe(404)
  })
})
