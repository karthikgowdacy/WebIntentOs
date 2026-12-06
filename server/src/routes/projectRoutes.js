import express from 'express';
import { z } from 'zod';
import { Project, PROJECT_PRIORITIES, PROJECT_STATUSES } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { recordAuditLog } from '../utils/auditLogger.js';
import { escapeRegex } from '../utils/regex.js';
import {
  canAccessProject,
  canCreateProject,
  canDeleteProject,
  canManageProject,
  getAccessibleProjectIds,
} from '../services/rbacService.js';

const router = express.Router();
router.use(requireAuth);

const createProjectSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1500).optional().default(''),
  ownerId: z.string().optional(),
  members: z.array(z.string()).optional().default([]),
  priority: z.enum(PROJECT_PRIORITIES).optional().default('medium'),
  status: z.enum(PROJECT_STATUSES).optional().default('active'),
  startDate: z.coerce.date().optional(),
  deadline: z.coerce.date(),
  progress: z.number().min(0).max(100).optional().default(0),
});

const updateProjectSchema = createProjectSchema.partial();

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { search, status, priority, page = 1, limit = 20 } = req.query;
    const accessibleIds = await getAccessibleProjectIds(req.user);

    const filter = {};
    if (accessibleIds !== null) {
      filter._id = { $in: accessibleIds };
    }
    if (status && PROJECT_STATUSES.includes(status)) filter.status = status;
    if (priority && PROJECT_PRIORITIES.includes(priority)) filter.priority = priority;
    if (search) {
      const safeSearch = escapeRegex(search);
      filter.$or = [
        { name: { $regex: safeSearch, $options: 'i' } },
        { description: { $regex: safeSearch, $options: 'i' } },
      ];
    }

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));
    const skip = (pageNum - 1) * limitNum;

    const [projects, total] = await Promise.all([
      Project.find(filter)
        .populate('ownerId', 'name email role jobTitle')
        .populate('members', 'name email role jobTitle')
        .sort({ deadline: 1, createdAt: -1 })
        .skip(skip)
        .limit(limitNum),
      Project.countDocuments(filter),
    ]);

    const projectIds = projects.map((p) => p._id);
    const taskCounts = await Task.aggregate([
      { $match: { projectId: { $in: projectIds } } },
      {
        $group: {
          _id: '$projectId',
          totalTasks: { $sum: 1 },
          completedTasks: {
            $sum: { $cond: [{ $eq: ['$status', 'Completed'] }, 1, 0] },
          },
          overdueTasks: {
            $sum: {
              $cond: [
                { $and: [{ $ne: ['$status', 'Completed'] }, { $lt: ['$dueDate', new Date()] }] },
                1,
                0,
              ],
            },
          },
        },
      },
    ]);

    const countMap = new Map(taskCounts.map((c) => [c._id.toString(), c]));
    const enriched = projects.map((p) => {
      const stats = countMap.get(p._id.toString()) || {
        totalTasks: 0,
        completedTasks: 0,
        overdueTasks: 0,
      };
      const obj = p.toObject();
      obj.taskStats = stats;
      if (stats.totalTasks > 0) {
        obj.progress = Math.round((stats.completedTasks / stats.totalTasks) * 100);
      }
      return obj;
    });

    res.json({
      success: true,
      data: enriched,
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
  '/',
  validateBody(createProjectSchema),
  asyncHandler(async (req, res) => {
    if (!canCreateProject(req.user)) {
      await recordAuditLog({
        userId: req.user._id,
        action: 'project.create',
        resultSummary: `Denied project creation by ${req.user.role}`,
        status: 'denied',
      });
      throw new AppError('Only Admins and Managers can create projects.', 403, 'FORBIDDEN');
    }

    const ownerId = req.body.ownerId && req.user.role === 'Admin' ? req.body.ownerId : req.user._id;
    const memberSet = new Set([...(req.body.members || []), ownerId.toString(), req.user._id.toString()]);

    const project = await Project.create({
      ...req.body,
      isDemo: Boolean(req.user.isDemo),
      workspaceId: req.user.isDemo ? req.user.workspaceId : null,
      ownerId,
      members: Array.from(memberSet),
    });

    const populated = await Project.findById(project._id)
      .populate('ownerId', 'name email role')
      .populate('members', 'name email role');

    await recordAuditLog({
      userId: req.user._id,
      action: 'project.create',
      result: { projectId: project._id, name: project.name },
      resultSummary: `Created project "${project.name}"`,
      status: 'success',
    });

    req.app.get('io')?.to(`workspace:${req.user.isDemo ? req.user.workspaceId : 'webintentos-company'}`).emit('workspace:updated', { type: 'project_created', projectId: project._id });

    res.status(201).json({ success: true, data: populated });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const project = await Project.findById(req.params.id)
      .populate('ownerId', 'name email role jobTitle')
      .populate('members', 'name email role jobTitle');

    if (!project) {
      throw new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND');
    }

    if (!canAccessProject(req.user, project)) {
      throw new AppError('You do not have access to this project.', 403, 'FORBIDDEN');
    }

    const tasks = await Task.find({ projectId: project._id })
      .populate('assignedTo', 'name email role')
      .sort({ dueDate: 1 });

    res.json({
      success: true,
      data: {
        ...project.toObject(),
        tasks,
      },
    });
  })
);

router.put(
  '/:id',
  validateBody(updateProjectSchema),
  asyncHandler(async (req, res) => {
    const project = await Project.findById(req.params.id);
    if (!project) {
      throw new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND');
    }

    if (!canManageProject(req.user, project)) {
      await recordAuditLog({
        userId: req.user._id,
        action: 'project.update',
        resultSummary: `Denied update on project "${project.name}"`,
        status: 'denied',
      });
      throw new AppError('You are not authorized to edit this project.', 403, 'FORBIDDEN');
    }

    const updates = { ...req.body };
    if (updates.members && !updates.members.includes(project.ownerId.toString())) {
      updates.members.push(project.ownerId.toString());
    }

    const updated = await Project.findByIdAndUpdate(project._id, updates, {
      new: true,
      runValidators: true,
    })
      .populate('ownerId', 'name email role')
      .populate('members', 'name email role');

    await recordAuditLog({
      userId: req.user._id,
      action: 'project.update',
      result: { projectId: updated._id, name: updated.name },
      resultSummary: `Updated project "${updated.name}"`,
      status: 'success',
    });

    req.app.get('io')?.to(`workspace:${req.user.isDemo ? req.user.workspaceId : 'webintentos-company'}`).emit('workspace:updated', { type: 'project_updated', projectId: updated._id });

    res.json({ success: true, data: updated });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const project = await Project.findById(req.params.id);
    if (!project) {
      throw new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND');
    }

    if (!canDeleteProject(req.user, project)) {
      await recordAuditLog({
        userId: req.user._id,
        action: 'project.delete',
        resultSummary: `Denied deletion of project "${project.name}" by ${req.user.role}`,
        status: 'denied',
      });
      throw new AppError('Only Admins are authorized to delete projects.', 403, 'FORBIDDEN');
    }

    const deletedTasks = await Task.deleteMany({ projectId: project._id });
    await Project.findByIdAndDelete(project._id);

    await recordAuditLog({
      userId: req.user._id,
      action: 'project.delete',
      result: { projectId: project._id, name: project.name, removedTasks: deletedTasks.deletedCount },
      resultSummary: `Deleted project "${project.name}" and ${deletedTasks.deletedCount} associated tasks`,
      status: 'success',
    });

    req.app.get('io')?.to(`workspace:${req.user.isDemo ? req.user.workspaceId : 'webintentos-company'}`).emit('workspace:updated', { type: 'project_deleted', projectId: project._id });

    res.json({
      success: true,
      data: {
        deletedProjectId: project._id,
        name: project.name,
        removedTasks: deletedTasks.deletedCount,
      },
    });
  })
);

export default router;
