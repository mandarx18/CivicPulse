import multer from 'multer';
import { AppError } from '../lib/errors.js';

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      return callback(new AppError(400, 'Photo must be JPEG, PNG, or WebP'));
    }
    callback(null, true);
  }
});

