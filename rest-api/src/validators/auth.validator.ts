import { z } from 'zod'

export const registerSchema = z.object({
  username: z.string().min(3).max(30),
  email: z.email(),
  password: z.string().min(6),
  name: z.string().min(2),
})
export type RegisterInput = z.infer<typeof registerSchema>

export const loginSchema = z.object({
  username: z.string(),
  password: z.string(),
})
export type LoginInput = z.infer<typeof loginSchema>

export const refreshSchema = z.object({
  refreshToken: z.string(),
})
export type RefreshInput = z.infer<typeof refreshSchema>
