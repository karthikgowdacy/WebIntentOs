import express from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { Notification } from '../models/Notification.js';
import { asyncHandler } from '../utils/errors.js';

const router = express.Router();
router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const workspace = req.user.isDemo
      ? { isDemo: true, workspaceId: req.user.workspaceId }
      : { isDemo: { $ne: true } };
    const notifications = await Notification.find({ userId: req.user._id, ...workspace })
      .sort({ createdAt: -1 })
      .limit(30);
    res.json({ success: true, data: notifications });
  })
);

router.patch(
  '/:id/read',
  validateBody(z.object({}).optional()),
  asyncHandler(async (req, res) => {
    const workspace = req.user.isDemo
      ? { isDemo: true, workspaceId: req.user.workspaceId }
      : { isDemo: { $ne: true } };
    const notification = await Notification.findOne({ _id: req.params.id, userId: req.user._id, ...workspace });
    if (notification) {
      notification.read = true;
      await notification.save();
    }
    res.json({ success: true, data: notification });
  })
);

export default router;
