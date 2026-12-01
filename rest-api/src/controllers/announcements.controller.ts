import type { RequestHandler } from 'express'
import createError from 'http-errors'
import type { z } from 'zod'

import prisma from '../../prisma/client.ts'
import type {
  createAnnouncementSchema,
  idParamsSchema,
  listQuerySchema,
  updateAnnouncementSchema,
} from '../validators/announcements.validator.ts'
import { publicUserSelect } from './auth.controller.ts'

const PER_PAGE = 10
const include = { user: { select: publicUserSelect } }

const assertOwner = async (id: number, userId: number) => {
  const announcement = await prisma.announcement.findUnique({ where: { id } })
  if (!announcement) {
    throw createError(404, 'Announcement not found')
  }
  if (announcement.userId !== userId) {
    throw createError(403, 'Access denied')
  }
}

export const list: RequestHandler = async (_req, res) => {
  const { search, sort, page } = res.locals.query as z.infer<
    typeof listQuerySchema
  >

  const where = search
    ? { title: { contains: search, mode: 'insensitive' as const } }
    : {}
  const [data, total] = await Promise.all([
    prisma.announcement.findMany({
      where,
      include,
      orderBy: { createdAt: sort === 'oldest' ? 'asc' : 'desc' },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
    }),
    prisma.announcement.count({ where }),
  ])

  res.json({
    data,
    pagination: {
      total,
      page,
      totalPages: Math.ceil(total / PER_PAGE),
      perPage: PER_PAGE,
    },
  })
}

export const getById: RequestHandler = async (_req, res) => {
  const { id } = res.locals.params as z.infer<typeof idParamsSchema>

  const announcement = await prisma.announcement.findUnique({
    where: { id },
    include,
  })
  if (!announcement) {
    throw createError(404, 'Announcement not found')
  }
  res.json(announcement)
}

export const create: RequestHandler = async (req, res) => {
  const body = res.locals.body as z.infer<typeof createAnnouncementSchema>

  const announcement = await prisma.announcement.create({
    data: { ...body, userId: req.user!.sub },
    include,
  })
  res.status(201).json(announcement)
}

export const update: RequestHandler = async (req, res) => {
  const { id } = res.locals.params as z.infer<typeof idParamsSchema>

  await assertOwner(id, req.user!.sub)
  const announcement = await prisma.announcement.update({
    where: { id },
    data: res.locals.body as z.infer<typeof updateAnnouncementSchema>,
    include,
  })
  res.json(announcement)
}

export const remove: RequestHandler = async (req, res) => {
  const { id } = res.locals.params as z.infer<typeof idParamsSchema>

  await assertOwner(id, req.user!.sub)
  await prisma.announcement.delete({ where: { id } })
  res.status(204).end()
}
