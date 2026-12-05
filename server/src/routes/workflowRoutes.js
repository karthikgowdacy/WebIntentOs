import express from 'express';
import { WorkflowRun } from '../models/WorkflowRun.js';
import { requireAuth } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { executeWorkflowById } from '../services/workflowEngine.js';
import { isAdmin } from '../services/rbacService.js';
import { workspaceRecordFilter } from '../services/workspaceIsolation.js';

const router = express.Router();
router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { status, page = 1, limit = 20 } = req.query;
    const filter = { ...workspaceRecordFilter(req.user) };
    if (!isAdmin(req.user)) {
      filter.userId = req.user._id;
    }
    if (status) {
      filter.status = status;
    }

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));
    const skip = (pageNum - 1) * limitNum;

    const [workflows, total] = await Promise.all([
      WorkflowRun.find(filter)
        .populate('userId', 'name email role')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum),
      WorkflowRun.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: workflows,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum),
      },
    });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const workflow = await WorkflowRun.findById(req.params.id).populate('userId', 'name email role');
    if (!workflow) {
      throw new AppError('Workflow run not found.', 404, 'WORKFLOW_NOT_FOUND');
    }
    if (!isAdmin(req.user) && workflow.userId?._id?.toString() !== req.user._id.toString()) {
      throw new AppError('You do not have access to this workflow run.', 403, 'FORBIDDEN');
    }

    res.json({ success: true, data: workflow });
  })
);

router.post(
  '/:id/execute',
  asyncHandler(async (req, res) => {
    const workflow = await executeWorkflowById({
      workflowId: req.params.id,
      user: req.user,
      io: req.app.get('io'),
    });

    res.json({ success: true, data: workflow });
  })
);

export default router;
