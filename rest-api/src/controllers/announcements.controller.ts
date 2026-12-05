import type { RequestHandler } from 'express'
import createError from 'http-errors'

import prisma from '../../prisma/client.ts'
import type {
  CreateAnnouncementInput,
  IdParams,
  ListQuery,
  UpdateAnnouncementInput,
} from '../validators/announcements.validator.ts'
import { publicUserSelect } from './auth.controller.ts'
import { uploadImage } from '../cloudinary.ts'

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
  const { search, sort, page } = res.locals.query as ListQuery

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
  const { id } = res.locals.params as IdParams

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
  const body = res.locals.body as CreateAnnouncementInput
  const imageUrl = req.file && await uploadImage(req.file.path)
  if (imageUrl) {
    req.log.info({ userId: req.user!.sub, imageUrl }, 'Image uploaded')
  }

  const announcement = await prisma.announcement.create({
    data: { ...body, userId: req.user!.sub, imageUrl },
    include,
  })

  req.log.info(
    { announcementId: announcement.id, userId: req.user!.sub },
    'Announcement created',
  )
  
  res.status(201).json(announcement)
}

export const update: RequestHandler = async (req, res) => {
  const { id } = res.locals.params as IdParams
  const body = res.locals.body as UpdateAnnouncementInput
  if (Object.keys(body).length === 0 && !req.file) {
    throw createError(400, 'At least one field or image is required')
  }

  await assertOwner(id, req.user!.sub)

  const imageUrl = req.file && await uploadImage(req.file.path)
  if (imageUrl) {
    req.log.info(
      { announcementId: id, userId: req.user!.sub, imageUrl },
      'Image uploaded',
    )
  }

  const announcement = await prisma.announcement.update({
    where: { id },
    data: {...body, imageUrl},
    include,
  })

  res.json(announcement)
}

export const remove: RequestHandler = async (req, res) => {
  const { id } = res.locals.params as IdParams

  await assertOwner(id, req.user!.sub)
  await prisma.announcement.delete({ where: { id } })

  res.status(204).end()
}
