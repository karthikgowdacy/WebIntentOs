import express from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Task, TASK_PRIORITIES, TASK_STATUSES } from '../models/Task.js';
import { Project } from '../models/Project.js';
import { User } from '../models/User.js';
import { TaskComment } from '../models/TaskComment.js';
import { Notification } from '../models/Notification.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { recordAuditLog } from '../utils/auditLogger.js';
import { escapeRegex } from '../utils/regex.js';
import { recalculateProjectProgress } from '../services/projectProgressService.js';
import {
  canAccessProject,
  canAssignTask,
  canCreateTask,
  canDeleteTask,
  canUpdateTaskDetails,
  canUpdateTaskStatus,
  canViewTask,
  getAccessibleProjectIds,
  isMember,
} from '../services/rbacService.js';

const router = express.Router();
router.use(requireAuth);

const createTaskSchema = z.object({
  title: z.string().trim().min(2).max(180),
  description: z.string().trim().max(2000).optional().default(''),
  projectId: z.string().min(1, 'Project is required'),
  assignedTo: z.string().nullable().optional().default(null),
  priority: z.enum(TASK_PRIORITIES).optional().default('medium'),
  status: z.enum(TASK_STATUSES).optional().default('Todo'),
  dueDate: z.coerce.date(),
});

const updateTaskSchema = createTaskSchema.partial();

async function findTaskByIdOrNumber(identifier) {
  if (mongoose.Types.ObjectId.isValid(identifier)) {
    return Task.findById(identifier);
  }
  const num = Number(identifier);
  if (Number.isInteger(num) && num > 0) {
    return Task.findOne({ taskNumber: num });
  }
  return null;
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const {
      search,
      status,
      priority,
      projectId,
      assignedTo,
      overdue,
      sort = 'dueDate_asc',
      page = 1,
      limit = 50,
    } = req.query;

    const accessibleProjectIds = await getAccessibleProjectIds(req.user);
    const filter = {};

    if (accessibleProjectIds !== null) {
      if (isMember(req.user)) {
        filter.$or = [
          { assignedTo: req.user._id },
          { projectId: { $in: accessibleProjectIds } },
        ];
      } else {
        filter.projectId = { $in: accessibleProjectIds };
      }
    }

    if (status && TASK_STATUSES.includes(status)) filter.status = status;
    if (priority && TASK_PRIORITIES.includes(priority)) filter.priority = priority;
    if (projectId && mongoose.Types.ObjectId.isValid(projectId)) filter.projectId = projectId;
    if (assignedTo === 'me') {
      filter.assignedTo = req.user._id;
    } else if (assignedTo && mongoose.Types.ObjectId.isValid(assignedTo)) {
      filter.assignedTo = assignedTo;
    }
    if (overdue === 'true') {
      filter.status = { $ne: 'Completed' };
      filter.dueDate = { $lt: new Date() };
    }
    if (search) {
      const safeSearch = escapeRegex(search);
      const searchConditions = [
        { title: { $regex: safeSearch, $options: 'i' } },
        { description: { $regex: safeSearch, $options: 'i' } },
      ];
      const maybeNum = Number(search.replace('#', ''));
      if (Number.isInteger(maybeNum) && maybeNum > 0) {
        searchConditions.push({ taskNumber: maybeNum });
      }
      filter.$and = [...(filter.$and || []), { $or: searchConditions }];
    }

    const sortObj =
      sort === 'dueDate_desc'
        ? { dueDate: -1 }
        : sort === 'created_desc'
        ? { createdAt: -1 }
        : { dueDate: 1, taskNumber: 1 };

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 50));
    const skip = (pageNum - 1) * limitNum;

    const [tasks, total] = await Promise.all([
      Task.find(filter)
        .populate('projectId', 'name status priority')
        .populate('assignedTo', 'name email role jobTitle')
        .populate('createdBy', 'name email role')
        .sort(sortObj)
        .skip(skip)
        .limit(limitNum),
      Task.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: tasks,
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
  validateBody(createTaskSchema),
  asyncHandler(async (req, res) => {
    const project = await Project.findById(req.body.projectId);
    if (!project) {
      throw new AppError('Target project does not exist.', 404, 'PROJECT_NOT_FOUND');
    }

    if (!canCreateTask(req.user, project)) {
      await recordAuditLog({
        userId: req.user._id,
        action: 'task.create',
        resultSummary: `Denied task creation in "${project.name}"`,
        status: 'denied',
      });
      throw new AppError('You do not have permission to create tasks in this project.', 403, 'FORBIDDEN');
    }

    if (req.body.assignedTo) {
      const assignee = await User.findById(req.body.assignedTo);
      if (!assignee || assignee.status !== 'active') {
        throw new AppError('Assigned employee does not exist or is inactive.', 400, 'INVALID_EMPLOYEE');
      }
    }

    const task = await Task.create({
      ...req.body,
      isDemo: Boolean(req.user.isDemo),
      workspaceId: req.user.isDemo ? req.user.workspaceId : null,
      createdBy: req.user._id,
    });

    await recalculateProjectProgress(project._id);

    const populated = await Task.findById(task._id)
      .populate('projectId', 'name status')
      .populate('assignedTo', 'name email role')
      .populate('createdBy', 'name email role');

    await recordAuditLog({
      userId: req.user._id,
      action: 'task.create',
      result: { taskId: task._id, taskNumber: task.taskNumber, title: task.title },
      resultSummary: `Created Task #${task.taskNumber}: "${task.title}"`,
      status: 'success',
    });

    req.app.get('io')?.to(`workspace:${req.user.isDemo ? req.user.workspaceId : 'webintentos-company'}`).emit('workspace:updated', { type: 'task_created', taskId: task._id });

    res.status(201).json({ success: true, data: populated });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const task = await findTaskByIdOrNumber(req.params.id);
    if (!task) {
      throw new AppError('Task not found.', 404, 'TASK_NOT_FOUND');
    }

    const project = await Project.findById(task.projectId);
    if (!canViewTask(req.user, task, project)) {
      throw new AppError('You do not have access to this task.', 403, 'FORBIDDEN');
    }

    const populated = await Task.findById(task._id)
      .populate('projectId', 'name status priority')
      .populate('assignedTo', 'name email role')
      .populate('createdBy', 'name email role');

    res.json({ success: true, data: populated });
  })
);

router.put(
  '/:id',
  validateBody(updateTaskSchema),
  asyncHandler(async (req, res) => {
    const task = await findTaskByIdOrNumber(req.params.id);
    if (!task) {
      throw new AppError('Task not found.', 404, 'TASK_NOT_FOUND');
    }

    const project = await Project.findById(task.projectId);
    const keys = Object.keys(req.body);
    const isStatusOnlyUpdate = keys.length > 0 && keys.every((k) => k === 'status');

    if (isStatusOnlyUpdate) {
      if (!canUpdateTaskStatus(req.user, task, project)) {
        await recordAuditLog({
          userId: req.user._id,
          action: 'task.updateStatus',
          resultSummary: `Denied status update on Task #${task.taskNumber}`,
          status: 'denied',
        });
        throw new AppError('You do not have permission to update this task status.', 403, 'FORBIDDEN');
      }
    } else {
      if (!canUpdateTaskDetails(req.user, task, project)) {
        await recordAuditLog({
          userId: req.user._id,
          action: 'task.update',
          resultSummary: `Denied full update on Task #${task.taskNumber}`,
          status: 'denied',
        });
        throw new AppError('Only Admins or project Managers can modify task details or assignments.', 403, 'FORBIDDEN');
      }
    }

    if (req.body.assignedTo !== undefined && req.body.assignedTo !== null) {
      if (!canAssignTask(req.user, project)) {
        throw new AppError('You do not have permission to reassign tasks.', 403, 'FORBIDDEN');
      }
      const assignee = await User.findById(req.body.assignedTo);
      if (!assignee || assignee.status !== 'active') {
        throw new AppError('Target employee does not exist or is inactive.', 400, 'INVALID_EMPLOYEE');
      }
    }

    if (req.body.projectId && req.body.projectId !== task.projectId.toString()) {
      const nextProject = await Project.findById(req.body.projectId);
      if (!nextProject || !canAccessProject(req.user, nextProject)) {
        throw new AppError('Target project is invalid or inaccessible.', 400, 'INVALID_PROJECT');
      }
    }

    Object.assign(task, req.body);
    await task.save();
    await recalculateProjectProgress(task.projectId);

    const populated = await Task.findById(task._id)
      .populate('projectId', 'name status priority')
      .populate('assignedTo', 'name email role')
      .populate('createdBy', 'name email role');

    await recordAuditLog({
      userId: req.user._id,
      action: isStatusOnlyUpdate ? 'task.updateStatus' : 'task.update',
      result: { taskId: task._id, taskNumber: task.taskNumber, status: task.status },
      resultSummary: `Updated Task #${task.taskNumber} (${task.status})`,
      status: 'success',
    });

    req.app.get('io')?.to(`workspace:${req.user.isDemo ? req.user.workspaceId : 'webintentos-company'}`).emit('workspace:updated', { type: 'task_updated', taskId: task._id });

    res.json({ success: true, data: populated });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const task = await findTaskByIdOrNumber(req.params.id);
    if (!task) {
      throw new AppError('Task not found.', 404, 'TASK_NOT_FOUND');
    }

    const project = await Project.findById(task.projectId);
    if (!canDeleteTask(req.user, project)) {
      await recordAuditLog({
        userId: req.user._id,
        action: 'task.delete',
        resultSummary: `Denied deletion of Task #${task.taskNumber}`,
        status: 'denied',
      });
      throw new AppError('You do not have permission to delete this task.', 403, 'FORBIDDEN');
    }

    await Task.findByIdAndDelete(task._id);
    await recalculateProjectProgress(task.projectId);

    await recordAuditLog({
      userId: req.user._id,
      action: 'task.delete',
      result: { taskId: task._id, taskNumber: task.taskNumber, title: task.title },
      resultSummary: `Deleted Task #${task.taskNumber}: "${task.title}"`,
      status: 'success',
    });

    req.app.get('io')?.to(`workspace:${req.user.isDemo ? req.user.workspaceId : 'webintentos-company'}`).emit('workspace:updated', { type: 'task_deleted', taskId: task._id });

    res.json({ success: true, data: { deletedTaskId: task._id, taskNumber: task.taskNumber } });
  })
);

const taskCommentSchema = z.object({ text: z.string().trim().min(1).max(2000) });

router.get(
  '/:id/comments',
  asyncHandler(async (req, res) => {
    const task = await findTaskByIdOrNumber(req.params.id);
    if (!task) throw new AppError('Task not found.', 404, 'TASK_NOT_FOUND');
    const project = await Project.findById(task.projectId);
    if (!canViewTask(req.user, task, project)) throw new AppError('You do not have access to this task.', 403, 'FORBIDDEN');

    const workspaceFilter = req.user.isDemo
      ? { isDemo: true, workspaceId: req.user.workspaceId }
      : { isDemo: { $ne: true }, workspaceId: null };
    const comments = await TaskComment.find({ taskId: task._id, ...workspaceFilter })
      .populate('userId', 'name email role')
      .sort({ createdAt: 1 });
    res.json({ success: true, data: comments });
  })
);

router.post(
  '/:id/comments',
  validateBody(taskCommentSchema),
  asyncHandler(async (req, res) => {
    const task = await findTaskByIdOrNumber(req.params.id);
    if (!task) throw new AppError('Task not found.', 404, 'TASK_NOT_FOUND');
    const project = await Project.findById(task.projectId);
    if (!canViewTask(req.user, task, project)) throw new AppError('You do not have access to this task.', 403, 'FORBIDDEN');

    const comment = await TaskComment.create({
      taskId: task._id,
      projectId: project._id,
      userId: req.user._id,
      text: req.body.text,
      isDemo: Boolean(req.user.isDemo),
      workspaceId: req.user.isDemo ? req.user.workspaceId : null,
    });

    const assigneeId = task.assignedTo?._id?.toString() || task.assignedTo?.toString();
    if (assigneeId && assigneeId !== req.user._id.toString()) {
      await Notification.create({
        userId: assigneeId,
        type: 'task_comment',
        title: `New comment on Task #${task.taskNumber}`,
        message: `${req.user.name}: ${req.body.text.slice(0, 240)}`,
        isDemo: Boolean(req.user.isDemo),
        workspaceId: req.user.isDemo ? req.user.workspaceId : null,
      });
    }

    await recordAuditLog({
      userId: req.user._id,
      action: 'task.comment',
      result: { taskId: task._id, taskNumber: task.taskNumber, commentId: comment._id },
      resultSummary: `Commented on Task #${task.taskNumber}`,
      status: 'success',
      isDemo: Boolean(req.user.isDemo),
      workspaceId: req.user.isDemo ? req.user.workspaceId : null,
    });

    req.app.get('io')?.to(`workspace:${req.user.isDemo ? req.user.workspaceId : 'webintentos-company'}`).emit('task:commented', {
      taskId: task._id,
      commentId: comment._id,
      text: comment.text,
      userId: req.user._id,
    });

    const populated = await TaskComment.findById(comment._id).populate('userId', 'name email role');
    res.status(201).json({ success: true, data: populated });
  })
);

export default router;
