import express from 'express';
import { z } from 'zod';
import { Approval } from '../models/Approval.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { approveAndExecute, rejectApproval } from '../services/workflowEngine.js';
import { isAdmin } from '../services/rbacService.js';
import { workspaceRecordFilter } from '../services/workspaceIsolation.js';

const router = express.Router();
router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { status, page = 1, limit = 30 } = req.query;
    const filter = { ...workspaceRecordFilter(req.user) };
    if (!isAdmin(req.user)) {
      filter.requestedBy = req.user._id;
    }
    if (status) {
      filter.status = status;
    }

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 30));
    const skip = (pageNum - 1) * limitNum;

    const [approvals, total] = await Promise.all([
      Approval.find(filter)
        .populate('requestedBy', 'name email role')
        .populate('approvedBy', 'name email role')
        .populate('workflowId', 'originalCommand currentStage status')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum),
      Approval.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: approvals,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum),
      },
    });
  })
);

router.post(
  '/:id/approve',
  asyncHandler(async (req, res) => {
    const existing = await Approval.findById(req.params.id);
    if (!existing) {
      throw new AppError('Approval request not found.', 404, 'APPROVAL_NOT_FOUND');
    }
    if (!isAdmin(req.user) && existing.requestedBy.toString() !== req.user._id.toString()) {
      throw new AppError('You are not authorized to approve this request.', 403, 'FORBIDDEN');
    }

    const result = await approveAndExecute({
      approvalId: req.params.id,
      reviewer: req.user,
      io: req.app.get('io'),
    });

    res.json({ success: true, data: result });
  })
);

const rejectSchema = z.object({
  reason: z.string().trim().max(400).optional().default('Rejected by user.'),
});

router.post(
  '/:id/reject',
  validateBody(rejectSchema),
  asyncHandler(async (req, res) => {
    const existing = await Approval.findById(req.params.id);
    if (!existing) {
      throw new AppError('Approval request not found.', 404, 'APPROVAL_NOT_FOUND');
    }
    if (!isAdmin(req.user) && existing.requestedBy.toString() !== req.user._id.toString()) {
      throw new AppError('You are not authorized to reject this request.', 403, 'FORBIDDEN');
    }

    const result = await rejectApproval({
      approvalId: req.params.id,
      reviewer: req.user,
      reason: req.body.reason,
      io: req.app.get('io'),
    });

    res.json({ success: true, data: result });
  })
);

export default router;
