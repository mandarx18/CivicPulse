import multer from 'multer';
import { AppError } from '../lib/errors.js';

const imageFileFilter = (_req, file, callback) => {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
    return callback(new AppError(400, 'Photo must be JPEG, PNG, or WebP'));
  }
  callback(null, true);
};

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter: imageFileFilter,
});

const uploadWithSequence = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 7 },
  fileFilter: imageFileFilter,
});

export const uploadLiveEvidence = [
  uploadWithSequence.fields([
    { name: 'photo', maxCount: 1 },
    { name: 'sequenceFrames', maxCount: 6 },
  ]),
  (req, _res, next) => {
    req.file = req.files?.photo?.[0] || req.file || null;
    req.sequenceFiles = Array.isArray(req.files?.sequenceFrames) ? req.files.sequenceFrames : [];
    next();
  },
];

