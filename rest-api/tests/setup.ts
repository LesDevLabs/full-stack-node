import { vi } from 'vitest'

vi.mock('../src/cloudinary.ts', () => ({ uploadImage: vi.fn() }))
