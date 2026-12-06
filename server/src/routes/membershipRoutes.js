import express from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { WorkspaceMembership } from '../models/WorkspaceMembership.js';
import { User } from '../models/User.js';
import { Notification } from '../models/Notification.js';
import { recordAuditLog } from '../utils/auditLogger.js';
import { PRODUCTION_WORKSPACE_ID } from '../services/workspaceService.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', requireRole('Admin'), asyncHandler(async (req, res) => {
  const status = ['pending', 'active', 'rejected', 'suspended'].includes(req.query.status) ? req.query.status : undefined;
  const filter = req.user.isDemo ? { isDemo: true, workspaceId: req.user.workspaceId } : { isDemo: false, workspaceId: PRODUCTION_WORKSPACE_ID };
  if (status) filter.status = status;
  const memberships = await WorkspaceMembership.find(filter).populate('userId', 'name email role jobTitle department status').populate('reviewedBy', 'name email role').sort({ requestedAt: -1 });
  res.json({ success: true, data: memberships });
}));

const reviewSchema = z.object({ comment: z.string().trim().min(3).max(1000) });

async function reviewMembership(req, res, next, approve) {
  const membership = await WorkspaceMembership.findById(req.params.id);
  if (!membership) throw new AppError('Membership request not found.', 404, 'MEMBERSHIP_NOT_FOUND');
  if (req.user.isDemo || membership.isDemo || membership.workspaceId !== PRODUCTION_WORKSPACE_ID) throw new AppError('Membership outside production workspace.', 403, 'WORKSPACE_FORBIDDEN');
  if (membership.status !== 'pending') throw new AppError('Membership request already reviewed.', 409, 'MEMBERSHIP_ALREADY_REVIEWED');
  if (membership.userId.toString() === req.user._id.toString()) throw new AppError('Cannot review your own membership request.', 403, 'SELF_REVIEW_FORBIDDEN');
  const user = await User.findById(membership.userId);
  if (!user) throw new AppError('Requested employee no longer exists.', 404, 'USER_NOT_FOUND');

  if (approve) {
    const approvedRole = membership.requestedRole === 'Manager' ? 'Manager' : 'Member';
    membership.role = approvedRole;
    membership.status = 'active';
    user.role = approvedRole;
    user.status = 'active';
  } else {
    membership.status = 'rejected';
    user.status = 'inactive';
  }
  membership.reviewedBy = req.user._id;
  membership.reviewedAt = new Date();
  membership.reviewComment = req.body.comment;
  await Promise.all([membership.save(), user.save()]);

  await Notification.create({
    userId: user._id,
    type: approve ? 'role_request_approved' : 'role_request_rejected',
    title: approve ? 'Membership approved' : 'Membership rejected',
    message: approve ? `Your ${membership.requestedRole} membership was approved.` : `Your membership request was rejected. ${req.body.comment}`,
    isDemo: false,
    workspaceId: PRODUCTION_WORKSPACE_ID,
  });
  await recordAuditLog({
    userId: req.user._id,
    action: approve ? 'membership.approve' : 'membership.reject',
    result: { membershipId: membership._id, targetUserId: user._id, approvedRole: approve ? membership.requestedRole : null },
    resultSummary: approve ? `Approved ${user.name} as ${membership.requestedRole}` : `Rejected ${user.name}'s membership request`,
    status: approve ? 'success' : 'rejected',
    metadata: { comment: req.body.comment, workspaceId: PRODUCTION_WORKSPACE_ID },
    isDemo: false,
    workspaceId: PRODUCTION_WORKSPACE_ID,
  });
  req.app.get('io')?.to(`workspace:${req.user.isDemo ? req.user.workspaceId : 'webintentos-company'}`).emit('membership:updated', { membershipId: membership._id, status: membership.status, userId: user._id });
  req.app.get('io')?.to(`user:${user._id.toString()}`).emit('membership:updated', { membershipId: membership._id, status: membership.status });
  res.json({ success: true, data: membership });
}

router.post('/:id/approve', requireRole('Admin'), validateBody(reviewSchema), asyncHandler(async (req, res) => reviewMembership(req, res, null, true)));
router.post('/:id/reject', requireRole('Admin'), validateBody(reviewSchema), asyncHandler(async (req, res) => reviewMembership(req, res, null, false)));

export default router;
