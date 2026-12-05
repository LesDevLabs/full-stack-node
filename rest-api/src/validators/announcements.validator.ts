import { z } from 'zod'

export const createAnnouncementSchema = z.object({
  title: z.string().min(5).max(50),
  description: z.string().min(10),
  price: z.coerce.number().positive(),
  category: z.enum(['sale', 'service', 'job', 'other']),
})
export type CreateAnnouncementInput = z.infer<typeof createAnnouncementSchema>

export const updateAnnouncementSchema = createAnnouncementSchema.partial()
export type UpdateAnnouncementInput = z.infer<typeof updateAnnouncementSchema>

export const idParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
})
export type IdParams = z.infer<typeof idParamsSchema>

export const listQuerySchema = z.object({
  search: z.string().optional(),
  sort: z.enum(['newest', 'oldest']).default('newest'),
  page: z.coerce.number().int().positive().default(1),
})
export type ListQuery = z.infer<typeof listQuerySchema>
