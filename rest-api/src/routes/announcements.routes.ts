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
import { upload } from '../middleware/upload.ts'

const router = Router()

router.get('/', validateQuery(listQuerySchema), list)
router.get('/:id', validateParams(idParamsSchema), getById)
router.post('/', authenticate, upload.single('image'), validateBody(createAnnouncementSchema), create)
router.patch(
  '/:id',
  authenticate,
  validateParams(idParamsSchema),
  upload.single('image'),
  validateBody(updateAnnouncementSchema),
  update,
)
router.delete('/:id', authenticate, validateParams(idParamsSchema), remove)

export default router
