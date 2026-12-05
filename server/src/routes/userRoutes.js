import express from 'express';
import { z } from 'zod';
import { User, USER_ROLES, USER_STATUSES } from '../models/User.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { recordAuditLog } from '../utils/auditLogger.js';
import { escapeRegex } from '../utils/regex.js';
import { workspaceUserFilter } from '../services/workspaceIsolation.js';

const router = express.Router();

router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { search, role, status } = req.query;
    const filter = { ...workspaceUserFilter(req.user) };
    if (role && USER_ROLES.includes(role)) filter.role = role;
    if (status && USER_STATUSES.includes(status)) filter.status = status;
    if (search) {
      const safeSearch = escapeRegex(search);
      filter.$or = [
        { name: { $regex: safeSearch, $options: 'i' } },
        { email: { $regex: safeSearch, $options: 'i' } },
        { department: { $regex: safeSearch, $options: 'i' } },
      ];
    }

    const users = await User.find(filter).select('-passwordHash -__v').sort({ role: 1, name: 1 });
    res.json({ success: true, data: users });
  })
);

const updateRoleSchema = z.object({
  role: z.enum(USER_ROLES),
});

router.patch(
  '/:id/role',
  requireRole('Admin'),
  validateBody(updateRoleSchema),
  asyncHandler(async (req, res) => {
    const target = await User.findById(req.params.id);
    if (!target) {
      throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
    }

    if (req.params.id === req.user._id.toString()) {
      throw new AppError('You cannot change your own role through this endpoint.', 403, 'SELF_ROLE_CHANGE_FORBIDDEN');
    }

    if (req.body.role === 'Admin') {
      throw new AppError('Admin role assignment requires authorized initial setup or a separate privileged process.', 403, 'ADMIN_ASSIGNMENT_FORBIDDEN');
    }

    if (Boolean(target.isDemo) !== Boolean(req.user.isDemo) || (req.user.isDemo && target.workspaceId !== req.user.workspaceId)) {
      throw new AppError('User is outside your workspace.', 403, 'WORKSPACE_FORBIDDEN');
    }

    const previousRole = target.role;
    target.role = req.body.role;
    await target.save();

    await recordAuditLog({
      userId: req.user._id,
      action: 'user.updateRole',
      result: { targetUserId: target._id, previousRole, newRole: target.role },
      resultSummary: `Updated ${target.name}'s role from ${previousRole} to ${target.role}`,
      status: 'success',
    });

    res.json({ success: true, data: target.toJSON() });
  })
);

const updateStatusSchema = z.object({
  status: z.enum(USER_STATUSES),
});

router.patch(
  '/:id/status',
  requireRole('Admin'),
  validateBody(updateStatusSchema),
  asyncHandler(async (req, res) => {
    if (req.params.id === req.user._id.toString() && req.body.status === 'inactive') {
      throw new AppError('You cannot deactivate your own Admin account.', 400, 'SELF_DEACTIVATION');
    }

    const target = await User.findById(req.params.id);
    if (!target) {
      throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
    }

    target.status = req.body.status;
    await target.save();

    await recordAuditLog({
      userId: req.user._id,
      action: 'user.updateStatus',
      result: { targetUserId: target._id, status: target.status },
      resultSummary: `Set ${target.name}'s account status to ${target.status}`,
      status: 'success',
    });

    res.json({ success: true, data: target.toJSON() });
  })
);

export default router;
