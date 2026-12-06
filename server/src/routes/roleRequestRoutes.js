import express from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { RoleRequest } from '../models/RoleRequest.js';
import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';
import { recordAuditLog } from '../utils/auditLogger.js';

const router = express.Router();
router.use(requireAuth);

const createSchema = z.object({
  reason: z.string().trim().min(10, 'Please provide at least 10 characters').max(1000),
});

function workspaceFilter(user) {
  return user.isDemo
    ? { isDemo: true, workspaceId: user.workspaceId }
    : { isDemo: { $ne: true } };
}

router.post(
  '/request',
  validateBody(createSchema),
  asyncHandler(async (req, res) => {
    if (req.user.role !== 'Member') {
      throw new AppError('Only Members can submit role upgrade requests.', 403, 'ROLE_REQUEST_NOT_MEMBER');
    }

    const workspace = workspaceFilter(req.user);
    const existing = await RoleRequest.findOne({
      userId: req.user._id,
      status: 'pending',
      ...workspace,
    });
    if (existing) {
      throw new AppError('A pending role upgrade request already exists.', 409, 'DUPLICATE_ROLE_REQUEST');
    }

    const roleRequest = await RoleRequest.create({
      userId: req.user._id,
      currentRole: req.user.role,
      requestedRole: 'Manager',
      reason: req.body.reason,
      status: 'pending',
      requestedAt: new Date(),
      isDemo: Boolean(req.user.isDemo),
      workspaceId: req.user.isDemo ? req.user.workspaceId : null,
    });

    await Notification.create({
      userId: req.user._id,
      type: 'role_request_submitted',
      title: 'Role upgrade request submitted',
      message: 'Your Manager role request is pending Admin review.',
      roleRequestId: roleRequest._id,
      isDemo: Boolean(req.user.isDemo),
      workspaceId: req.user.isDemo ? req.user.workspaceId : null,
    });

    await recordAuditLog({
      userId: req.user._id,
      action: 'roleRequest.submit',
      result: { roleRequestId: roleRequest._id, requestedRole: 'Manager' },
      resultSummary: `${req.user.name} submitted a Manager role upgrade request`,
      status: 'pending_approval',
      metadata: { roleRequestId: roleRequest._id, isDemo: Boolean(req.user.isDemo), workspaceId: req.user.workspaceId || null },
      isDemo: Boolean(req.user.isDemo),
      workspaceId: req.user.isDemo ? req.user.workspaceId : null,
    });

    req.app.get('io')?.to(`role:Admin:${req.user.isDemo ? req.user.workspaceId : 'webintentos-company'}`).emit('role-request:created', { roleRequestId: roleRequest._id });
    res.status(201).json({ success: true, data: await RoleRequest.findById(roleRequest._id).populate('userId', 'name email role jobTitle department') });
  })
);

router.get(
  '/mine',
  asyncHandler(async (req, res) => {
    const requests = await RoleRequest.find({
      userId: req.user._id,
      ...workspaceFilter(req.user),
    }).populate('reviewedBy', 'name email role').sort({ requestedAt: -1 });
    res.json({ success: true, data: requests });
  })
);

router.get(
  '/pending-count',
  requireRole('Admin'),
  asyncHandler(async (req, res) => {
    const total = await RoleRequest.countDocuments({ status: 'pending', ...workspaceFilter(req.user) });
    res.json({ success: true, data: { pending: total } });
  })
);

router.get(
  '/',
  requireRole('Admin'),
  asyncHandler(async (req, res) => {
    const status = ['pending', 'approved', 'rejected'].includes(req.query.status)
      ? req.query.status
      : undefined;
    const filter = { ...workspaceFilter(req.user) };
    if (status) filter.status = status;

    const requests = await RoleRequest.find(filter)
      .populate('userId', 'name email role jobTitle department status')
      .populate('reviewedBy', 'name email role')
      .sort({ requestedAt: -1 });
    res.json({ success: true, data: requests });
  })
);

const reviewSchema = z.object({
  adminComment: z.string().trim().min(3).max(1000),
});

router.post(
  '/:id/approve',
  requireRole('Admin'),
  validateBody(reviewSchema),
  asyncHandler(async (req, res) => {
    const roleRequest = await RoleRequest.findOne({ _id: req.params.id, ...workspaceFilter(req.user) });
    if (!roleRequest) throw new AppError('Role request not found.', 404, 'ROLE_REQUEST_NOT_FOUND');
    if (roleRequest.status !== 'pending') throw new AppError('This role request was already reviewed.', 409, 'ROLE_REQUEST_ALREADY_REVIEWED');
    if (roleRequest.userId.toString() === req.user._id.toString()) throw new AppError('Administrators cannot approve their own role request.', 403, 'SELF_APPROVAL_FORBIDDEN');

    const target = await User.findById(roleRequest.userId);
    if (!target) throw new AppError('Requested employee no longer exists.', 404, 'USER_NOT_FOUND');
    if (target.role !== 'Member') throw new AppError('Role request is no longer valid because the employee role changed.', 409, 'ROLE_REQUEST_INVALID');
    if (roleRequest.requestedRole === 'Admin') throw new AppError('Admin role assignments require the separate privileged setup process.', 403, 'ADMIN_REQUEST_FORBIDDEN');

    target.role = 'Manager';
    await target.save();

    roleRequest.status = 'approved';
    roleRequest.reviewedBy = req.user._id;
    roleRequest.reviewedAt = new Date();
    roleRequest.adminComment = req.body.adminComment;
    await roleRequest.save();

    await Notification.create({
      userId: target._id,
      type: 'role_request_approved',
      title: 'Manager role request approved',
      message: `Your role was changed to Manager. ${req.body.adminComment}`,
      roleRequestId: roleRequest._id,
      isDemo: roleRequest.isDemo,
      workspaceId: roleRequest.workspaceId,
    });

    await recordAuditLog({
      userId: req.user._id,
      action: 'roleRequest.approve',
      result: { roleRequestId: roleRequest._id, targetUserId: target._id, previousRole: 'Member', newRole: 'Manager' },
      resultSummary: `Approved ${target.name}'s request and changed role Member → Manager`,
      status: 'success',
      metadata: { adminComment: req.body.adminComment, roleRequestId: roleRequest._id, isDemo: roleRequest.isDemo, workspaceId: roleRequest.workspaceId },
      isDemo: roleRequest.isDemo,
      workspaceId: roleRequest.workspaceId,
    });

    req.app.get('io')?.to(`workspace:${req.user.isDemo ? req.user.workspaceId : 'webintentos-company'}`).emit('role-request:updated', { roleRequestId: roleRequest._id, status: 'approved' });
    res.json({ success: true, data: await RoleRequest.findById(roleRequest._id).populate('userId', 'name email role jobTitle department').populate('reviewedBy', 'name email role') });
  })
);

router.post(
  '/:id/reject',
  requireRole('Admin'),
  validateBody(reviewSchema),
  asyncHandler(async (req, res) => {
    const roleRequest = await RoleRequest.findOne({ _id: req.params.id, ...workspaceFilter(req.user) });
    if (!roleRequest) throw new AppError('Role request not found.', 404, 'ROLE_REQUEST_NOT_FOUND');
    if (roleRequest.status !== 'pending') throw new AppError('This role request was already reviewed.', 409, 'ROLE_REQUEST_ALREADY_REVIEWED');
    if (roleRequest.userId.toString() === req.user._id.toString()) throw new AppError('Administrators cannot review their own role request.', 403, 'SELF_REVIEW_FORBIDDEN');

    roleRequest.status = 'rejected';
    roleRequest.reviewedBy = req.user._id;
    roleRequest.reviewedAt = new Date();
    roleRequest.adminComment = req.body.adminComment;
    await roleRequest.save();

    await Notification.create({
      userId: roleRequest.userId,
      type: 'role_request_rejected',
      title: 'Manager role request rejected',
      message: `Your role remains Member. ${req.body.adminComment}`,
      roleRequestId: roleRequest._id,
      isDemo: roleRequest.isDemo,
      workspaceId: roleRequest.workspaceId,
    });

    await recordAuditLog({
      userId: req.user._id,
      action: 'roleRequest.reject',
      result: { roleRequestId: roleRequest._id, targetUserId: roleRequest.userId, currentRole: 'Member' },
      resultSummary: `Rejected an employee's Manager role request; user remains Member`,
      status: 'rejected',
      metadata: { adminComment: req.body.adminComment, roleRequestId: roleRequest._id, isDemo: roleRequest.isDemo, workspaceId: roleRequest.workspaceId },
    });

    req.app.get('io')?.to(`workspace:${req.user.isDemo ? req.user.workspaceId : 'webintentos-company'}`).emit('role-request:updated', { roleRequestId: roleRequest._id, status: 'rejected' });
    res.json({ success: true, data: await RoleRequest.findById(roleRequest._id).populate('userId', 'name email role jobTitle department').populate('reviewedBy', 'name email role') });
  })
);

export default router;
