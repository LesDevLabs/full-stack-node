import multer from "multer"
import createError from "http-errors"

const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp']

export const upload = multer({
  storage: multer.diskStorage({
    destination: 'uploads/',
    filename: (_req, file, cb) => {
      cb(null, `${file.originalname}_${Date.now().toString(36)}`)
    },
  }),
  limits: {
    fileSize: 15 * 1024 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    if (!allowedMimeTypes.includes(file.mimetype)) {
      return cb(createError(400, 'Allowed only .jpg, .jpeg, .png and .webp'))
    }
    cb(null, true)
  },
})