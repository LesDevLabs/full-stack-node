import { Router } from 'express'

import {
  create,
  getById,
  list,
  remove,
  update,
} from '../controllers/announcements.controller.ts'
import { authenticate } from '../middleware/authenticate.ts'
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../middleware/validate.ts'
import {
  createAnnouncementSchema,
  idParamsSchema,
  listQuerySchema,
  updateAnnouncementSchema,
} from '../validators/announcements.validator.ts'

const router = Router()

router.get('/', validateQuery(listQuerySchema), list)
router.get('/:id', validateParams(idParamsSchema), getById)
router.post('/', authenticate, validateBody(createAnnouncementSchema), create)
router.patch(
  '/:id',
  authenticate,
  validateParams(idParamsSchema),
  validateBody(updateAnnouncementSchema),
  update,
)
router.delete('/:id', authenticate, validateParams(idParamsSchema), remove)

export default router
