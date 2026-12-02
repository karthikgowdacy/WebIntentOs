import express from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { asyncHandler } from '../utils/errors.js';
import { planWorkflowFromCommand } from '../services/workflowEngine.js';

const router = express.Router();
router.use(requireAuth);

const planSchema = z.object({
  command: z.string().trim().min(2, 'Please enter a natural-language command').max(1000),
  allowFallback: z.boolean().optional().default(false),
});

router.post(
  '/plan',
  validateBody(planSchema),
  asyncHandler(async (req, res) => {
    const workflow = await planWorkflowFromCommand({
      command: req.body.command,
      user: req.user,
      allowFallback: req.body.allowFallback,
      geminiClientOverride: req.app.get('geminiClientOverride') || null,
      io: req.app.get('io'),
    });

    res.status(201).json({
      success: true,
      data: workflow,
    });
  })
);

export default router;
