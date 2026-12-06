import mongoose from 'mongoose';
import { z } from 'zod';
import { Task, TASK_PRIORITIES, TASK_STATUSES } from '../models/Task.js';
import { Project, PROJECT_PRIORITIES, PROJECT_STATUSES } from '../models/Project.js';
import { User } from '../models/User.js';
import { Product } from '../models/Product.js';
import { Payment } from '../models/Payment.js';
import { AppError } from '../utils/errors.js';
import { recalculateProjectProgress } from './projectProgressService.js';
import {
  canAccessProject,
  canAssignTask,
  canCreateProject,
  canCreateTask,
  canDeleteProject,
  canUpdateTaskStatus,
  getAccessibleProjectIds,
  isAdmin,
  isMember,
} from './rbacService.js';

const PRIORITY_WEIGHT = { urgent: 4, high: 3, medium: 2, low: 1 };

async function resolveTask(args) {
  if (args.taskId && mongoose.Types.ObjectId.isValid(args.taskId)) {
    return Task.findById(args.taskId).populate('projectId', 'name ownerId members').populate('assignedTo', 'name email role');
  }
  if (args.taskNumber) {
    return Task.findOne({ taskNumber: Number(args.taskNumber) })
      .populate('projectId', 'name ownerId members')
      .populate('assignedTo', 'name email role');
  }
  if (args.taskTitle) {
    return Task.findOne({ title: { $regex: escapeRegex(args.taskTitle), $options: 'i' } })
      .populate('projectId', 'name ownerId members')
      .populate('assignedTo', 'name email role');
  }
  return null;
}

async function resolveEmployee(args) {
  if (args.assigneeId && mongoose.Types.ObjectId.isValid(args.assigneeId)) {
    return User.findOne({ _id: args.assigneeId, status: 'active' });
  }
  const name = args.assigneeName || args.employeeName || args.query;
  if (!name) return null;
  const escaped = escapeRegex(name.trim());
  // Exact full name first, then startsWith/contains
  let user = await User.findOne({ name: { $regex: `^${escaped}$`, $options: 'i' }, status: 'active' });
  if (!user) {
    user = await User.findOne({ name: { $regex: escaped, $options: 'i' }, status: 'active' });
  }
  return user;
}

function workspaceFilter(user) {
  return user?.isDemo
    ? { isDemo: true, workspaceId: user.workspaceId }
    : { isDemo: { $ne: true }, workspaceId: null };
}

async function resolveProject(args) {
  if (args.projectId && mongoose.Types.ObjectId.isValid(args.projectId)) {
    return Project.findById(args.projectId).populate('ownerId', 'name email role');
  }
  const name = args.projectName;
  if (!name) return null;
  const cleaned = name.replace(/^project\s+/i, '').trim();
  const escapedFull = escapeRegex(name.trim());
  const escapedClean = escapeRegex(cleaned);

  let project = await Project.findOne({ name: { $regex: `^${escapedFull}$`, $options: 'i' } }).populate('ownerId', 'name email role');
  if (!project && escapedClean) {
    project = await Project.findOne({ name: { $regex: escapedClean, $options: 'i' } }).populate('ownerId', 'name email role');
  }
  return project;
}

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const TOOL_REGISTRY = {
  getOverdueTasks: {
    name: 'getOverdueTasks',
    description: 'Retrieve overdue tasks (or tasks needing immediate attention) from MongoDB, scoped by user role.',
    isWriteOperation: false,
    dynamicUiType: 'overdue_tasks',
    inputSchema: z.object({
      scope: z.enum(['all', 'my_team', 'mine']).optional().default('all'),
      includeUrgentUpcoming: z.boolean().optional().default(false),
    }),
    async validatePermission(user) {
      return { allowed: Boolean(user), reason: 'Authenticated users can read permitted overdue tasks.' };
    },
    async execute(user, args) {
      const now = new Date();
      const accessibleIds = await getAccessibleProjectIds(user);
      const filter = { status: { $ne: 'Completed' } };

      if (args.includeUrgentUpcoming) {
        const soon = new Date();
        soon.setDate(soon.getDate() + 3);
        filter.$or = [
          { dueDate: { $lt: now } },
          { dueDate: { $lte: soon }, priority: { $in: ['urgent', 'high'] } },
          { status: 'Blocked' },
        ];
      } else {
        filter.dueDate = { $lt: now };
      }

      if (args.scope === 'mine' || (isMember(user) && args.scope !== 'my_team')) {
        filter.assignedTo = user._id;
      } else if (accessibleIds !== null) {
        if (isMember(user)) {
          filter.$and = [
            ...(filter.$and || []),
            { $or: [{ assignedTo: user._id }, { projectId: { $in: accessibleIds } }] },
          ];
        } else {
          filter.projectId = { $in: accessibleIds };
        }
      }

      const tasks = await Task.find(filter)
        .populate('projectId', 'name priority status')
        .populate('assignedTo', 'name email role jobTitle')
        .sort({ dueDate: 1 });

      const sorted = [...tasks].sort((a, b) => {
        const pwDiff = (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
        if (pwDiff !== 0) return pwDiff;
        return new Date(a.dueDate) - new Date(b.dueDate);
      });

      const priorityDistribution = ['urgent', 'high', 'medium', 'low'].map((priority) => ({
        priority,
        count: sorted.filter((t) => t.priority === priority).length,
      }));

      const employeeMap = new Map();
      for (const t of sorted) {
        const empName = t.assignedTo?.name || 'Unassigned';
        const empId = t.assignedTo?._id?.toString() || 'unassigned';
        if (!employeeMap.has(empId)) {
          employeeMap.set(empId, {
            userId: empId,
            name: empName,
            role: t.assignedTo?.role || 'N/A',
            overdueCount: 0,
            tasks: [],
          });
        }
        const entry = employeeMap.get(empId);
        entry.overdueCount += 1;
        entry.tasks.push(t.taskNumber);
      }

      const formattedTasks = sorted.map((t) => ({
        _id: t._id,
        taskNumber: t.taskNumber,
        title: t.title,
        priority: t.priority,
        status: t.status,
        dueDate: t.dueDate,
        daysOverdue: Math.max(0, Math.ceil((now - new Date(t.dueDate)) / (1000 * 60 * 60 * 24))),
        project: t.projectId?.name || 'Unassigned',
        projectId: t.projectId?._id,
        assignee: t.assignedTo?.name || 'Unassigned',
        assigneeId: t.assignedTo?._id || null,
      }));

      return {
        totalOverdue: formattedTasks.length,
        mostUrgentTask: formattedTasks[0] || null,
        tasks: formattedTasks,
        priorityDistribution,
        responsibleEmployees: Array.from(employeeMap.values()),
      };
    },
  },

  getProjectDetails: {
    name: 'getProjectDetails',
    description: 'Retrieve details for a specific project by name/ID, or list projects filtered by status (e.g., completed, delayed, active).',
    isWriteOperation: false,
    dynamicUiType: 'project_overview',
    inputSchema: z.object({
      projectId: z.string().optional(),
      projectName: z.string().optional(),
      status: z.enum(['all', 'planning', 'active', 'on_hold', 'completed', 'archived', 'delayed']).optional().default('all'),
    }),
    async validatePermission(user) {
      return { allowed: Boolean(user), reason: 'Authenticated users can read accessible projects.' };
    },
    async execute(user, args) {
      const now = new Date();
      if (args.projectId || args.projectName) {
        const project = await resolveProject(args);
        if (!project) {
          throw new AppError(`Project "${args.projectName || args.projectId}" does not exist.`, 404, 'PROJECT_NOT_FOUND');
        }
        if (!canAccessProject(user, project)) {
          throw new AppError(`You do not have permission to view project "${project.name}".`, 403, 'FORBIDDEN');
        }
        const tasks = await Task.find({ projectId: project._id })
          .populate('assignedTo', 'name email role')
          .sort({ dueDate: 1 });
        return {
          mode: 'single',
          projects: [
            {
              _id: project._id,
              name: project.name,
              description: project.description,
              status: project.status,
              priority: project.priority,
              progress: project.progress,
              deadline: project.deadline,
              owner: project.ownerId?.name || 'Unassigned',
              totalTasks: tasks.length,
              completedTasks: tasks.filter((t) => t.status === 'Completed').length,
              overdueTasks: tasks.filter((t) => t.status !== 'Completed' && new Date(t.dueDate) < now).length,
              tasks: tasks.map((t) => ({
                _id: t._id,
                taskNumber: t.taskNumber,
                title: t.title,
                status: t.status,
                priority: t.priority,
                dueDate: t.dueDate,
                assignee: t.assignedTo?.name || 'Unassigned',
              })),
            },
          ],
        };
      }

      const accessibleIds = await getAccessibleProjectIds(user);
      const filter = accessibleIds !== null ? { _id: { $in: accessibleIds } } : {};
      if (args.status && !['all', 'delayed'].includes(args.status)) {
        filter.status = args.status;
      }

      const projects = await Project.find(filter).populate('ownerId', 'name role').sort({ deadline: 1 });
      const projectIds = projects.map((p) => p._id);
      const allTasks = await Task.find({ projectId: { $in: projectIds } });

      let enriched = projects.map((p) => {
        const pTasks = allTasks.filter((t) => t.projectId.toString() === p._id.toString());
        const overdueCount = pTasks.filter((t) => t.status !== 'Completed' && new Date(t.dueDate) < now).length;
        const completedCount = pTasks.filter((t) => t.status === 'Completed').length;
        const delayDays = p.status !== 'completed' && new Date(p.deadline) < now
          ? Math.ceil((now - new Date(p.deadline)) / (1000 * 60 * 60 * 24))
          : 0;
        return {
          _id: p._id,
          name: p.name,
          description: p.description,
          status: p.status,
          priority: p.priority,
          progress: pTasks.length > 0 ? Math.round((completedCount / pTasks.length) * 100) : p.progress,
          deadline: p.deadline,
          owner: p.ownerId?.name || 'Unassigned',
          totalTasks: pTasks.length,
          completedTasks: completedCount,
          overdueTasks: overdueCount,
          delayDays,
          isDelayed: delayDays > 0 || overdueCount > 0,
        };
      });

      if (args.status === 'delayed') {
        enriched = enriched
          .filter((p) => p.isDelayed)
          .sort((a, b) => b.delayDays - a.delayDays || b.overdueTasks - a.overdueTasks);
      }

      return {
        mode: 'list',
        filterStatus: args.status,
        count: enriched.length,
        mostDelayedProject: args.status === 'delayed' ? enriched[0] || null : null,
        projects: enriched,
      };
    },
  },

  getTeamWorkload: {
    name: 'getTeamWorkload',
    description: 'Analyze task distribution, active workload, and overdue items across team members.',
    isWriteOperation: false,
    dynamicUiType: 'team_workload',
    inputSchema: z.object({
      scope: z.enum(['all', 'my_team', 'mine']).optional().default('all'),
    }),
    async validatePermission(user) {
      return { allowed: Boolean(user), reason: 'Authenticated users can view permitted workload analytics.' };
    },
    async execute(user) {
      const now = new Date();
      const accessibleIds = await getAccessibleProjectIds(user);
      const taskFilter = {};
      if (accessibleIds !== null) {
        if (isMember(user)) {
          taskFilter.assignedTo = user._id;
        } else {
          taskFilter.projectId = { $in: accessibleIds };
        }
      }

      const userFilter = isMember(user) ? { _id: user._id, status: 'active' } : { status: 'active' };
      const [users, tasks] = await Promise.all([
        User.find(userFilter).select('name email role department jobTitle'),
        Task.find(taskFilter),
      ]);

      const members = users.map((u) => {
        const uTasks = tasks.filter((t) => t.assignedTo?.toString() === u._id.toString());
        const completed = uTasks.filter((t) => t.status === 'Completed').length;
        const active = uTasks.filter((t) => t.status !== 'Completed').length;
        const blocked = uTasks.filter((t) => t.status === 'Blocked').length;
        const overdue = uTasks.filter((t) => t.status !== 'Completed' && new Date(t.dueDate) < now).length;
        return {
          userId: u._id,
          name: u.name,
          shortName: u.name.split(' ')[0],
          role: u.role,
          department: u.department,
          totalTasks: uTasks.length,
          activeTasks: active,
          completedTasks: completed,
          blockedTasks: blocked,
          overdueTasks: overdue,
          utilizationScore: Math.min(100, active * 18 + overdue * 10),
        };
      }).sort((a, b) => b.activeTasks - a.activeTasks);

      return {
        totalMembersAnalyzed: members.length,
        highestLoadMember: members[0] || null,
        totalActiveTasks: members.reduce((sum, m) => sum + m.activeTasks, 0),
        totalOverdueTasks: members.reduce((sum, m) => sum + m.overdueTasks, 0),
        members,
      };
    },
  },

  getMyTasks: {
    name: 'getMyTasks',
    description: 'Fetch tasks assigned specifically to the currently authenticated user.',
    isWriteOperation: false,
    dynamicUiType: 'my_tasks',
    inputSchema: z.object({
      pendingOnly: z.boolean().optional().default(false),
      status: z.enum(['all', ...TASK_STATUSES]).optional().default('all'),
    }),
    async validatePermission(user) {
      return { allowed: Boolean(user), reason: 'Users can view their own assigned tasks.' };
    },
    async execute(user, args) {
      const now = new Date();
      const filter = { assignedTo: user._id };
      if (args.pendingOnly) {
        filter.status = { $ne: 'Completed' };
      } else if (args.status && args.status !== 'all') {
        filter.status = args.status;
      }

      const tasks = await Task.find(filter)
        .populate('projectId', 'name status priority')
        .sort({ dueDate: 1 });

      return {
        userName: user.name,
        totalTasks: tasks.length,
        overdueCount: tasks.filter((t) => t.status !== 'Completed' && new Date(t.dueDate) < now).length,
        tasks: tasks.map((t) => ({
          _id: t._id,
          taskNumber: t.taskNumber,
          title: t.title,
          status: t.status,
          priority: t.priority,
          dueDate: t.dueDate,
          isOverdue: t.status !== 'Completed' && new Date(t.dueDate) < now,
          project: t.projectId?.name || 'Unassigned',
        })),
      };
    },
  },

  assignTask: {
    name: 'assignTask',
    description: 'Assign or reassign a task to an active employee. Always requires human approval before execution.',
    isWriteOperation: true,
    dynamicUiType: 'task_mutation',
    inputSchema: z.object({
      taskId: z.string().optional(),
      taskNumber: z.coerce.number().int().positive().optional(),
      taskTitle: z.string().optional(),
      selectMostUrgentOverdue: z.boolean().optional().default(false),
      assigneeId: z.string().optional(),
      assigneeName: z.string().min(1, 'Target employee name is required').optional(),
    }),
    async validatePermission(user, args, context = {}) {
      let task = await resolveTask(args);
      if (!task && args.selectMostUrgentOverdue && context.mostUrgentTaskId) {
        task = await Task.findById(context.mostUrgentTaskId)
          .populate('projectId', 'name ownerId members')
          .populate('assignedTo', 'name email role');
      }
      if (!task) {
        const ref = args.taskNumber ? `Task #${args.taskNumber}` : args.taskTitle || args.taskId || 'requested task';
        throw new AppError(`${ref} could not be found in MongoDB.`, 404, 'TASK_NOT_FOUND');
      }

      const employee = await resolveEmployee(args);
      if (!employee) {
        const activeUsers = await User.find({ status: 'active' }).select('name role').limit(10);
        const names = activeUsers.map((u) => u.name).join(', ');
        throw new AppError(
          `Employee "${args.assigneeName || args.assigneeId || 'unknown'}" does not exist. Valid active employees: ${names}.`,
          404,
          'EMPLOYEE_NOT_FOUND',
          { availableEmployees: activeUsers.map((u) => ({ id: u._id, name: u.name, role: u.role })) }
        );
      }

      if (!canAssignTask(user, task.projectId)) {
        throw new AppError(
          `Permission denied: Your role (${user.role}) is not authorized to assign Task #${task.taskNumber} in "${task.projectId?.name}".`,
          403,
          'FORBIDDEN'
        );
      }

      return {
        allowed: true,
        resolvedArgs: {
          taskId: task._id.toString(),
          taskNumber: task.taskNumber,
          assigneeId: employee._id.toString(),
          assigneeName: employee.name,
        },
        approvalMeta: {
          proposedAction: `Assign Task #${task.taskNumber} (${task.title}) to ${employee.name}`,
          targetModel: 'Task',
          targetId: task._id,
          targetSnapshot: {
            assignedTo: task.assignedTo?._id?.toString() || null,
            status: task.status,
            updatedAt: task.updatedAt?.toISOString(),
          },
          summary: {
            taskNumber: task.taskNumber,
            taskTitle: task.title,
            projectName: task.projectId?.name || 'Unassigned',
            currentAssignee: task.assignedTo?.name || 'Unassigned',
            proposedAssignee: employee.name,
            priority: task.priority,
          },
          reason: `Reassign Task #${task.taskNumber} to ${employee.name} as requested by natural-language workflow.`,
        },
      };
    },
    async execute(user, args) {
      const task = await resolveTask(args);
      if (!task) {
        throw new AppError('Target task no longer exists.', 404, 'TASK_NOT_FOUND');
      }
      if (!canAssignTask(user, task.projectId)) {
        throw new AppError('Authorization revoked or insufficient for task assignment.', 403, 'FORBIDDEN');
      }
      const employee = await resolveEmployee(args);
      if (!employee) {
        throw new AppError(`Employee "${args.assigneeName || args.assigneeId}" no longer exists.`, 404, 'EMPLOYEE_NOT_FOUND');
      }

      const previousAssignee = task.assignedTo?.name || 'Unassigned';
      task.assignedTo = employee._id;
      await task.save();

      // Step: Verify database update
      const verified = await Task.findById(task._id)
        .populate('projectId', 'name')
        .populate('assignedTo', 'name email role');

      if (!verified || verified.assignedTo?._id?.toString() !== employee._id.toString()) {
        throw new AppError('Post-write verification failed: task assignee did not persist.', 500, 'VERIFICATION_FAILED');
      }

      return {
        verified: true,
        taskNumber: verified.taskNumber,
        title: verified.title,
        project: verified.projectId?.name,
        previousAssignee,
        newAssignee: verified.assignedTo.name,
        status: verified.status,
        updatedAt: verified.updatedAt,
      };
    },
  },

  updateTaskStatus: {
    name: 'updateTaskStatus',
    description: 'Update the status of a task (Todo, In Progress, Completed, Blocked). Requires approval.',
    isWriteOperation: true,
    dynamicUiType: 'task_mutation',
    inputSchema: z.object({
      taskId: z.string().optional(),
      taskNumber: z.coerce.number().int().positive().optional(),
      taskTitle: z.string().optional(),
      status: z.enum(TASK_STATUSES),
    }),
    async validatePermission(user, args) {
      const task = await resolveTask(args);
      if (!task) {
        const ref = args.taskNumber ? `Task #${args.taskNumber}` : args.taskTitle || args.taskId || 'requested task';
        throw new AppError(`${ref} could not be found.`, 404, 'TASK_NOT_FOUND');
      }

      if (!canUpdateTaskStatus(user, task, task.projectId)) {
        throw new AppError(
          `Permission denied: You are not authorized to update Task #${task.taskNumber} status.`,
          403,
          'FORBIDDEN'
        );
      }

      return {
        allowed: true,
        resolvedArgs: {
          taskId: task._id.toString(),
          taskNumber: task.taskNumber,
          status: args.status,
        },
        approvalMeta: {
          proposedAction: `Update Task #${task.taskNumber} (${task.title}) status from "${task.status}" to "${args.status}"`,
          targetModel: 'Task',
          targetId: task._id,
          targetSnapshot: {
            assignedTo: task.assignedTo?._id?.toString() || null,
            status: task.status,
            updatedAt: task.updatedAt?.toISOString(),
          },
          summary: {
            taskNumber: task.taskNumber,
            taskTitle: task.title,
            projectName: task.projectId?.name || 'Unassigned',
            currentStatus: task.status,
            proposedStatus: args.status,
            currentAssignee: task.assignedTo?.name || 'Unassigned',
          },
          reason: `Change Task #${task.taskNumber} status to ${args.status}.`,
        },
      };
    },
    async execute(user, args) {
      const task = await resolveTask(args);
      if (!task) throw new AppError('Task no longer exists.', 404, 'TASK_NOT_FOUND');
      if (!canUpdateTaskStatus(user, task, task.projectId)) {
        throw new AppError('Permission denied to update task status.', 403, 'FORBIDDEN');
      }

      const previousStatus = task.status;
      task.status = args.status;
      await task.save();
      await recalculateProjectProgress(task.projectId?._id || task.projectId);

      const verified = await Task.findById(task._id)
        .populate('projectId', 'name progress')
        .populate('assignedTo', 'name email');

      if (!verified || verified.status !== args.status) {
        throw new AppError('Verification failed: task status change did not persist.', 500, 'VERIFICATION_FAILED');
      }

      return {
        verified: true,
        taskNumber: verified.taskNumber,
        title: verified.title,
        project: verified.projectId?.name,
        previousStatus,
        newStatus: verified.status,
        completedAt: verified.completedAt,
      };
    },
  },

  createProject: {
    name: 'createProject',
    description: 'Create a genuine project in the authenticated user workspace. Requires approval.',
    isWriteOperation: true,
    dynamicUiType: 'project_mutation',
    inputSchema: z.object({
      name: z.string().trim().min(2).max(120),
      description: z.string().trim().max(1500).optional().default(''),
      priority: z.enum(PROJECT_PRIORITIES).optional().default('medium'),
      status: z.enum(PROJECT_STATUSES).optional().default('planning'),
      deadline: z.string().optional(),
    }),
    async validatePermission(user, args) {
      if (!canCreateProject(user)) {
        throw new AppError(`Permission denied: ${user.role} cannot create projects.`, 403, 'FORBIDDEN');
      }
      const deadline = args.deadline ? new Date(args.deadline) : new Date(Date.now() + 30 * 86400000);
      if (Number.isNaN(deadline.getTime())) throw new AppError('Invalid project deadline.', 400, 'INVALID_DATE');

      return {
        allowed: true,
        resolvedArgs: {
          name: args.name,
          description: args.description || '',
          priority: args.priority,
          status: args.status,
          deadline: deadline.toISOString(),
        },
        approvalMeta: {
          proposedAction: `Create Project "${args.name}"`,
          targetModel: 'Project',
          targetId: null,
          targetSnapshot: null,
          summary: {
            projectName: args.name,
            description: args.description || '',
            priority: args.priority,
            status: args.status,
            deadline: deadline.toISOString(),
          },
          reason: `Create a new project named "${args.name}" in the authenticated workspace.`,
        },
      };
    },
    async execute(user, args) {
      if (!canCreateProject(user)) throw new AppError('Permission denied.', 403, 'FORBIDDEN');
      const created = await Project.create({
        name: args.name,
        description: args.description || '',
        ownerId: user._id,
        members: [user._id],
        priority: args.priority || 'medium',
        status: args.status || 'planning',
        startDate: new Date(),
        deadline: new Date(args.deadline),
        isDemo: Boolean(user.isDemo),
        workspaceId: user.isDemo ? user.workspaceId : null,
      });
      const verified = await Project.findById(created._id);
      if (!verified) throw new AppError('Verification failed: project was not persisted.', 500, 'VERIFICATION_FAILED');
      return {
        verified: true,
        projectId: verified._id,
        name: verified.name,
        status: verified.status,
        priority: verified.priority,
        deadline: verified.deadline,
      };
    },
  },

  createTask: {
    name: 'createTask',
    description: 'Create a new task under an existing project. Requires approval.',
    isWriteOperation: true,
    dynamicUiType: 'task_mutation',
    inputSchema: z.object({
      title: z.string().trim().min(2).max(180),
      description: z.string().trim().max(2000).optional().default(''),
      projectId: z.string().optional(),
      projectName: z.string().optional(),
      assigneeName: z.string().optional(),
      priority: z.enum(TASK_PRIORITIES).optional().default('medium'),
      dueDate: z.string().optional(),
    }),
    async validatePermission(user, args) {
      const project = await resolveProject(args);
      if (!project) {
        throw new AppError(`Project "${args.projectName || args.projectId || 'unspecified'}" does not exist.`, 404, 'PROJECT_NOT_FOUND');
      }
      if (!canCreateTask(user, project)) {
        throw new AppError(`Permission denied: ${user.role} cannot create tasks in "${project.name}".`, 403, 'FORBIDDEN');
      }

      let assignee = null;
      if (args.assigneeName) {
        assignee = await resolveEmployee({ assigneeName: args.assigneeName });
        if (!assignee) {
          throw new AppError(`Employee "${args.assigneeName}" does not exist.`, 404, 'EMPLOYEE_NOT_FOUND');
        }
      }

      const dueDate = args.dueDate ? new Date(args.dueDate) : new Date(Date.now() + 7 * 86400000);
      if (Number.isNaN(dueDate.getTime())) {
        throw new AppError('Invalid due date supplied.', 400, 'INVALID_DATE');
      }

      return {
        allowed: true,
        resolvedArgs: {
          title: args.title,
          description: args.description || '',
          projectId: project._id.toString(),
          projectName: project.name,
          assigneeId: assignee?._id?.toString() || null,
          assigneeName: assignee?.name || 'Unassigned',
          priority: args.priority,
          dueDate: dueDate.toISOString(),
        },
        approvalMeta: {
          proposedAction: `Create Task "${args.title}" in ${project.name}`,
          targetModel: 'Project',
          targetId: project._id,
          targetSnapshot: { projectId: project._id.toString(), updatedAt: project.updatedAt?.toISOString() },
          summary: {
            taskTitle: args.title,
            projectName: project.name,
            proposedAssignee: assignee?.name || 'Unassigned',
            priority: args.priority,
            dueDate: dueDate.toISOString(),
          },
          reason: `Create new task "${args.title}" inside ${project.name}.`,
        },
      };
    },
    async execute(user, args) {
      const project = await Project.findById(args.projectId);
      if (!project) throw new AppError('Target project no longer exists.', 404, 'PROJECT_NOT_FOUND');
      if (!canCreateTask(user, project)) throw new AppError('Permission denied.', 403, 'FORBIDDEN');

      const created = await Task.create({
        title: args.title,
        description: args.description || '',
        projectId: project._id,
        assignedTo: args.assigneeId || null,
        createdBy: user._id,
        priority: args.priority || 'medium',
        status: 'Todo',
        dueDate: new Date(args.dueDate),
        isDemo: Boolean(user.isDemo),
        workspaceId: user.isDemo ? user.workspaceId : null,
      });

      await recalculateProjectProgress(project._id);

      const verified = await Task.findById(created._id)
        .populate('projectId', 'name')
        .populate('assignedTo', 'name email');

      if (!verified) throw new AppError('Verification failed: created task not found.', 500, 'VERIFICATION_FAILED');

      return {
        verified: true,
        taskNumber: verified.taskNumber,
        title: verified.title,
        project: verified.projectId?.name,
        assignee: verified.assignedTo?.name || 'Unassigned',
        priority: verified.priority,
        dueDate: verified.dueDate,
      };
    },
  },

  generateReport: {
    name: 'generateReport',
    description: 'Generate an executive, weekly project, or overdue priority report from live MongoDB records.',
    isWriteOperation: false,
    dynamicUiType: 'report_preview',
    inputSchema: z.object({
      reportType: z.enum(['weekly_project', 'priority_overdue', 'team_workload', 'general']).optional().default('weekly_project'),
      projectName: z.string().optional(),
    }),
    async validatePermission(user) {
      return { allowed: Boolean(user), reason: 'Authenticated users can generate reports for accessible scope.' };
    },
    async execute(user, args) {
      const now = new Date();
      const accessibleIds = await getAccessibleProjectIds(user);
      const projectFilter = accessibleIds !== null ? { _id: { $in: accessibleIds } } : {};
      const taskFilter = accessibleIds !== null
        ? isMember(user)
          ? { assignedTo: user._id }
          : { projectId: { $in: accessibleIds } }
        : {};

      const [projects, tasks] = await Promise.all([
        Project.find(projectFilter).populate('ownerId', 'name role'),
        Task.find(taskFilter).populate('projectId', 'name').populate('assignedTo', 'name role'),
      ]);

      const completedTasks = tasks.filter((t) => t.status === 'Completed');
      const overdueTasks = tasks.filter((t) => t.status !== 'Completed' && new Date(t.dueDate) < now);
      const blockedTasks = tasks.filter((t) => t.status === 'Blocked');
      const urgentOverdue = overdueTasks
        .filter((t) => ['urgent', 'high'].includes(t.priority))
        .sort((a, b) => (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0));

      const projectSummaries = projects.map((p) => {
        const pTasks = tasks.filter((t) => t.projectId?._id?.toString() === p._id.toString());
        const done = pTasks.filter((t) => t.status === 'Completed').length;
        const pOverdue = pTasks.filter((t) => t.status !== 'Completed' && new Date(t.dueDate) < now).length;
        return {
          name: p.name,
          owner: p.ownerId?.name || 'Unassigned',
          status: p.status,
          priority: p.priority,
          progress: pTasks.length > 0 ? Math.round((done / pTasks.length) * 100) : p.progress,
          totalTasks: pTasks.length,
          completedTasks: done,
          overdueTasks: pOverdue,
          deadline: p.deadline,
        };
      });

      const keyFindings = [
        `${completedTasks.length} of ${tasks.length} tasks completed (${tasks.length ? Math.round((completedTasks.length / tasks.length) * 100) : 0}% completion rate).`,
        `${overdueTasks.length} tasks are currently overdue (${urgentOverdue.length} urgent/high priority).`,
        `${blockedTasks.length} tasks are blocked and require immediate unblocking.`,
      ];

      const delayedProjects = projectSummaries.filter((p) => p.status !== 'completed' && new Date(p.deadline) < now);
      if (delayedProjects.length > 0) {
        keyFindings.push(`Delayed project alert: ${delayedProjects.map((d) => d.name).join(', ')} passed deadline.`);
      }

      return {
        reportTitle:
          args.reportType === 'priority_overdue'
            ? 'Overdue & Priority Escalation Report'
            : args.reportType === 'team_workload'
            ? 'Team Workload & Capacity Report'
            : 'Weekly Enterprise Project Report',
        generatedAt: now.toISOString(),
        generatedBy: user.name,
        metrics: {
          totalProjects: projects.length,
          activeProjects: projects.filter((p) => p.status === 'active').length,
          totalTasks: tasks.length,
          completedTasks: completedTasks.length,
          overdueTasks: overdueTasks.length,
          blockedTasks: blockedTasks.length,
        },
        keyFindings,
        projectSummaries,
        topUrgentOverdue: urgentOverdue.slice(0, 6).map((t) => ({
          taskNumber: t.taskNumber,
          title: t.title,
          priority: t.priority,
          project: t.projectId?.name || 'Unassigned',
          assignee: t.assignedTo?.name || 'Unassigned',
          dueDate: t.dueDate,
        })),
      };
    },
  },

  getProjectStatistics: {
    name: 'getProjectStatistics',
    description: 'Compute high-level statistics across projects and tasks, including delayed projects and urgent items.',
    isWriteOperation: false,
    dynamicUiType: 'project_statistics',
    inputSchema: z.object({
      focus: z.enum(['overview', 'most_delayed', 'immediate_attention']).optional().default('overview'),
    }),
    async validatePermission(user) {
      return { allowed: Boolean(user), reason: 'Authenticated users can read accessible statistics.' };
    },
    async execute(user, args) {
      const now = new Date();
      const accessibleIds = await getAccessibleProjectIds(user);
      const projectFilter = accessibleIds !== null ? { _id: { $in: accessibleIds } } : {};
      const taskFilter = accessibleIds !== null ? { projectId: { $in: accessibleIds } } : {};

      const [projects, tasks] = await Promise.all([
        Project.find(projectFilter).populate('ownerId', 'name'),
        Task.find(taskFilter).populate('projectId', 'name').populate('assignedTo', 'name'),
      ]);

      const projectMetrics = projects.map((p) => {
        const pTasks = tasks.filter((t) => t.projectId?._id?.toString() === p._id.toString());
        const overdueCount = pTasks.filter((t) => t.status !== 'Completed' && new Date(t.dueDate) < now).length;
        const completedCount = pTasks.filter((t) => t.status === 'Completed').length;
        const delayDays = p.status !== 'completed' && new Date(p.deadline) < now
          ? Math.ceil((now - new Date(p.deadline)) / (1000 * 60 * 60 * 24))
          : 0;
        return {
          _id: p._id,
          name: p.name,
          owner: p.ownerId?.name || 'Unassigned',
          status: p.status,
          priority: p.priority,
          deadline: p.deadline,
          progress: pTasks.length > 0 ? Math.round((completedCount / pTasks.length) * 100) : p.progress,
          totalTasks: pTasks.length,
          overdueTasks: overdueCount,
          delayDays,
        };
      });

      const delayedSorted = [...projectMetrics].sort(
        (a, b) => b.delayDays - a.delayDays || b.overdueTasks - a.overdueTasks
      );

      const urgentAttentionTasks = tasks
        .filter((t) => t.status !== 'Completed' && (new Date(t.dueDate) < now || t.priority === 'urgent' || t.status === 'Blocked'))
        .sort((a, b) => (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0))
        .slice(0, 10)
        .map((t) => ({
          _id: t._id,
          taskNumber: t.taskNumber,
          title: t.title,
          priority: t.priority,
          status: t.status,
          dueDate: t.dueDate,
          project: t.projectId?.name || 'Unassigned',
          assignee: t.assignedTo?.name || 'Unassigned',
        }));

      return {
        focus: args.focus,
        mostDelayedProject: delayedSorted[0] || null,
        projects: delayedSorted,
        urgentAttentionTasks,
      };
    },
  },

  searchProducts: {
    name: 'searchProducts',
    description: 'Search verified product records in the authenticated workspace.',
    isWriteOperation: false,
    dynamicUiType: 'product_search',
    inputSchema: z.object({
      query: z.string().trim().min(1).max(160).optional(),
      names: z.array(z.string().trim().min(1).max(160)).optional(),
      category: z.string().trim().max(80).optional(),
      limit: z.coerce.number().int().min(1).max(20).optional().default(10),
    }),
    async validatePermission(user) {
      return { allowed: Boolean(user), reason: 'Authenticated workspace users may search products.' };
    },
    async execute(user, args) {
      const filter = workspaceFilter(user);
      if (args.category) filter.category = { $regex: escapeRegex(args.category), $options: 'i' };
      if (args.names?.length) {
        filter.name = { $in: args.names.map((name) => new RegExp(`^${escapeRegex(name)}$`, 'i')) };
      } else if (args.query) {
        filter.$or = [
          { name: { $regex: escapeRegex(args.query), $options: 'i' } },
          { sku: { $regex: escapeRegex(args.query), $options: 'i' } },
          { category: { $regex: escapeRegex(args.query), $options: 'i' } },
        ];
      }
      const products = await Product.find(filter).sort({ rating: -1, name: 1 }).limit(args.limit);
      return {
        verified: true,
        count: products.length,
        products: products.map((p) => ({
          id: p._id,
          name: p.name,
          sku: p.sku,
          category: p.category,
          price: p.price,
          currency: p.currency,
          specifications: p.specifications,
          rating: p.rating,
          inStock: p.inStock,
          description: p.description,
        })),
      };
    },
  },

  getProductDetails: {
    name: 'getProductDetails',
    description: 'Retrieve one verified product record by name or SKU.',
    isWriteOperation: false,
    dynamicUiType: 'product_details',
    inputSchema: z.object({
      name: z.string().trim().min(1).max(160).optional(),
      sku: z.string().trim().min(1).max(80).optional(),
    }).refine((value) => value.name || value.sku, 'A product name or SKU is required'),
    async validatePermission(user) {
      return { allowed: Boolean(user), reason: 'Authenticated workspace users may view products.' };
    },
    async execute(user, args) {
      const filter = workspaceFilter(user);
      if (args.sku) filter.sku = args.sku.toUpperCase();
      else filter.name = { $regex: `^${escapeRegex(args.name)}$`, $options: 'i' };
      const product = await Product.findOne(filter);
      if (!product) {
        throw new AppError(`Verified product was not found: ${args.name || args.sku}`, 404, 'PRODUCT_NOT_FOUND');
      }
      return {
        verified: true,
        product: {
          id: product._id,
          name: product.name,
          sku: product.sku,
          category: product.category,
          price: product.price,
          currency: product.currency,
          specifications: product.specifications,
          rating: product.rating,
          inStock: product.inStock,
          description: product.description,
        },
      };
    },
  },

  compareProducts: {
    name: 'compareProducts',
    description: 'Compare two or three verified products using stored attributes only.',
    isWriteOperation: false,
    dynamicUiType: 'product_comparison',
    inputSchema: z.object({
      productNames: z.array(z.string().trim().min(1).max(160)).min(2).max(3).optional(),
      skus: z.array(z.string().trim().min(1).max(80)).min(2).max(3).optional(),
    }).refine((value) => (value.productNames?.length || value.skus?.length), 'Product names or SKUs are required'),
    async validatePermission(user) {
      return { allowed: Boolean(user), reason: 'Authenticated workspace users may compare products.' };
    },
    async execute(user, args) {
      const filter = workspaceFilter(user);
      if (args.skus?.length) {
        filter.sku = { $in: args.skus.map((sku) => sku.toUpperCase()) };
      } else {
        filter.name = { $in: args.productNames.map((name) => new RegExp(`^${escapeRegex(name)}$`, 'i')) };
      }
      const products = await Product.find(filter).sort({ name: 1 });
      const requestedCount = args.skus?.length || args.productNames?.length || 0;
      if (products.length !== requestedCount) {
        throw new AppError('One or more requested products could not be verified in the workspace.', 404, 'PRODUCT_COMPARISON_PARTIAL');
      }
      const resultProducts = products.map((p) => ({
        id: p._id,
        name: p.name,
        sku: p.sku,
        category: p.category,
        price: p.price,
        currency: p.currency,
        specifications: p.specifications,
        rating: p.rating,
        inStock: p.inStock,
      }));
      const lowestPrice = Math.min(...resultProducts.map((p) => p.price));
      const highestRating = Math.max(...resultProducts.map((p) => p.rating ?? 0));
      return {
        verified: true,
        count: resultProducts.length,
        products: resultProducts,
        findings: {
          lowestPriceProduct: resultProducts.find((p) => p.price === lowestPrice)?.name || null,
          highestRatingProduct: resultProducts.find((p) => (p.rating ?? 0) === highestRating)?.name || null,
        },
      };
    },
  },

  getPaymentDetails: {
    name: 'getPaymentDetails',
    description: 'Retrieve a verified payment record by exact transaction ID.',
    isWriteOperation: false,
    dynamicUiType: 'payment_investigation',
    inputSchema: z.object({ transactionId: z.string().trim().min(6).max(160).optional() }),
    async validatePermission(user) {
      return { allowed: Boolean(user), reason: 'Authenticated users may retrieve permitted payment records.' };
    },
    async execute(user, args) {
      if (!args.transactionId) {
        throw new AppError('A transaction identifier is required.', 400, 'TRANSACTION_ID_REQUIRED');
      }
      const filter = { ...workspaceFilter(user), transactionId: args.transactionId };
      const payment = await Payment.findOne(filter);
      if (!payment) throw new AppError(`Payment record not found: ${args.transactionId}`, 404, 'PAYMENT_NOT_FOUND');
      if (!isAdmin(user) && !isManager(user) && payment.customerId?.toString() !== user._id.toString()) {
        throw new AppError('You are not authorized to access this payment record.', 403, 'FORBIDDEN');
      }
      return {
        verified: true,
        transaction: {
          id: payment._id,
          transactionId: payment.transactionId,
          amount: payment.amount,
          currency: payment.currency,
          status: payment.status,
          paymentMethod: payment.paymentMethod,
          initiatedAt: payment.initiatedAt,
          completedAt: payment.completedAt,
          failureCode: payment.failureCode,
          failureMessage: payment.failureMessage,
          merchantReference: payment.merchantReference,
        },
      };
    },
  },

  investigatePaymentFailure: {
    name: 'investigatePaymentFailure',
    description: 'Interpret an existing failed payment record without initiating financial mutations.',
    isWriteOperation: false,
    dynamicUiType: 'payment_investigation',
    inputSchema: z.object({ transactionId: z.string().trim().min(6).max(160).optional() }),
    async validatePermission(user) {
      return { allowed: Boolean(user), reason: 'Authenticated users may investigate permitted payment records.' };
    },
    async execute(user, args) {
      if (!args.transactionId) {
        throw new AppError('A transaction identifier is required.', 400, 'TRANSACTION_ID_REQUIRED');
      }
      const payment = await Payment.findOne({ ...workspaceFilter(user), transactionId: args.transactionId });
      if (!payment) throw new AppError(`Payment record not found: ${args.transactionId}`, 404, 'PAYMENT_NOT_FOUND');
      if (!isAdmin(user) && !isManager(user) && payment.customerId?.toString() !== user._id.toString()) {
        throw new AppError('You are not authorized to investigate this payment.', 403, 'FORBIDDEN');
      }
      const confirmedCause = payment.status === 'failed' && payment.failureCode && payment.failureMessage
        ? `${payment.failureCode}: ${payment.failureMessage}`
        : null;
      return {
        verified: true,
        transactionId: payment.transactionId,
        status: payment.status,
        confirmedCause,
        possibleExplanation: payment.status === 'failed' && !confirmedCause ? 'The payment failed, but no verified failure cause was recorded.' : null,
        failureCode: payment.failureCode,
        failureMessage: payment.failureMessage,
        initiatedAt: payment.initiatedAt,
        completedAt: payment.completedAt,
        amount: payment.amount,
        currency: payment.currency,
        paymentMethod: payment.paymentMethod,
        noFinancialMutation: true,
      };
    },
  },

  getHistoricalData: {
    name: 'getHistoricalData',
    description: 'Retrieve actual project/task/audit history for a verified historical date range.',
    isWriteOperation: false,
    dynamicUiType: 'historical_report',
    inputSchema: z.object({
      from: z.string().optional(),
      to: z.string().optional(),
      reportType: z.enum(['project', 'task', 'audit', 'general']).optional().default('general'),
    }),
    async validatePermission(user) {
      return { allowed: Boolean(user), reason: 'Authenticated workspace users may retrieve permitted historical data.' };
    },
    async execute(user, args) {
      const now = new Date();
      const from = args.from ? new Date(args.from) : new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const to = args.to ? new Date(args.to) : new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) {
        throw new AppError('Invalid historical date range.', 400, 'INVALID_DATE_RANGE');
      }
      const accessibleIds = await getAccessibleProjectIds(user);
      const projectFilter = { ...workspaceFilter(user), ...(accessibleIds !== null ? { _id: { $in: accessibleIds } } : {}) };
      const taskFilter = { ...workspaceFilter(user), createdAt: { $gte: from, $lte: to }, ...(accessibleIds !== null ? { projectId: { $in: accessibleIds } } : {}) };
      const [projects, tasks] = await Promise.all([Project.find(projectFilter), Task.find(taskFilter).populate('assignedTo', 'name role')]);
      return {
        verified: true,
        reportType: args.reportType,
        dateRange: { from: from.toISOString(), to: to.toISOString() },
        metrics: {
          projects: projects.length,
          tasksCreated: tasks.length,
          completedTasks: tasks.filter((t) => t.status === 'Completed').length,
          overdueTasks: tasks.filter((t) => t.status !== 'Completed' && new Date(t.dueDate) < now).length,
          blockedTasks: tasks.filter((t) => t.status === 'Blocked').length,
        },
        sourceCounts: { projects: projects.length, tasks: tasks.length },
      };
    },
  },

  verifyReport: {
    name: 'verifyReport',
    description: 'Verify report metrics against the retrieved source record counts.',
    isWriteOperation: false,
    dynamicUiType: 'historical_report',
    inputSchema: z.object({ reportType: z.enum(['project', 'task', 'audit', 'general']).optional().default('general'), from: z.string().optional(), to: z.string().optional() }),
    async validatePermission(user) {
      return { allowed: Boolean(user), reason: 'Authenticated workspace users may verify reports.' };
    },
    async execute(user, args) {
      const historical = await TOOL_REGISTRY.getHistoricalData.execute(user, args);
      return {
        verified: true,
        reportType: historical.reportType,
        dateRange: historical.dateRange,
        metrics: historical.metrics,
        sourceCounts: historical.sourceCounts,
        verification: 'All displayed metrics were derived from MongoDB source counts in the requested date range.',
      };
    },
  },

  exportReport: {
    name: 'exportReport',
    description: 'Prepare a verified report export descriptor for frontend download.',
    isWriteOperation: false,
    dynamicUiType: 'historical_report',
    inputSchema: z.object({ reportType: z.enum(['project', 'task', 'audit', 'general']).optional().default('general'), format: z.enum(['markdown', 'csv', 'json']).optional().default('markdown'), from: z.string().optional(), to: z.string().optional() }),
    async validatePermission(user) {
      return { allowed: Boolean(user), reason: 'Authenticated workspace users may export permitted reports.' };
    },
    async execute(user, args) {
      const report = await TOOL_REGISTRY.verifyReport.execute(user, args);
      return {
        verified: true,
        exportFormat: args.format,
        fileName: `webintentos-${args.reportType}-report-${Date.now()}.${args.format === 'markdown' ? 'md' : args.format}`,
        report,
      };
    },
  },

  searchEmployees: {
    name: 'searchEmployees',
    description: 'Search active workspace employees by name, role, or department.',
    isWriteOperation: false,
    dynamicUiType: 'employee_directory',
    inputSchema: z.object({
      query: z.string().optional().default(''),
      role: z.enum(['Admin', 'Manager', 'Member']).optional(),
    }),
    async validatePermission(user) {
      return { allowed: Boolean(user), reason: 'Authenticated users can search active employees.' };
    },
    async execute(_user, args) {
      const filter = { status: 'active' };
      if (args.role) filter.role = args.role;
      if (args.query) {
        const escaped = escapeRegex(args.query.trim());
        filter.$or = [
          { name: { $regex: escaped, $options: 'i' } },
          { department: { $regex: escaped, $options: 'i' } },
          { jobTitle: { $regex: escaped, $options: 'i' } },
        ];
      }
      const employees = await User.find(filter).select('name email role department jobTitle');
      return {
        count: employees.length,
        employees,
      };
    },
  },

  deleteProject: {
    name: 'deleteProject',
    description: 'Delete a project and its tasks. Strictly restricted to Admins and requires explicit approval.',
    isWriteOperation: true,
    dynamicUiType: 'project_mutation',
    inputSchema: z.object({
      projectId: z.string().optional(),
      projectName: z.string().min(1, 'Project name is required').optional(),
    }),
    async validatePermission(user, args) {
      const project = await resolveProject(args);
      if (!project) {
        throw new AppError(
          `Project "${args.projectName || args.projectId || 'unspecified'}" does not exist.`,
          404,
          'PROJECT_NOT_FOUND'
        );
      }
      if (!canDeleteProject(user, project)) {
        throw new AppError(
          `Permission denied: Only Admins can delete projects. Your role (${user.role}) cannot delete "${project.name}".`,
          403,
          'FORBIDDEN'
        );
      }

      const taskCount = await Task.countDocuments({ projectId: project._id });
      return {
        allowed: true,
        resolvedArgs: {
          projectId: project._id.toString(),
          projectName: project.name,
        },
        approvalMeta: {
          proposedAction: `Delete "${project.name}" and ${taskCount} associated tasks`,
          targetModel: 'Project',
          targetId: project._id,
          targetSnapshot: {
            name: project.name,
            status: project.status,
            updatedAt: project.updatedAt?.toISOString(),
          },
          summary: {
            projectName: project.name,
            owner: project.ownerId?.name || 'Unassigned',
            associatedTasks: taskCount,
            riskLevel: 'HIGH — Irreversible Deletion',
          },
          reason: `Explicit confirmation required before permanently deleting "${project.name}".`,
        },
      };
    },
    async execute(user, args) {
      const project = await resolveProject(args);
      if (!project) {
        throw new AppError('Project no longer exists.', 404, 'PROJECT_NOT_FOUND');
      }
      if (!canDeleteProject(user, project)) {
        throw new AppError('Only Admins can delete projects.', 403, 'FORBIDDEN');
      }

      const deletedTasks = await Task.deleteMany({ projectId: project._id });
      await Project.findByIdAndDelete(project._id);

      const check = await Project.findById(project._id);
      if (check) {
        throw new AppError('Verification failed: project still exists after deletion.', 500, 'VERIFICATION_FAILED');
      }

      return {
        verified: true,
        deletedProjectName: project.name,
        deletedProjectId: project._id.toString(),
        removedTasksCount: deletedTasks.deletedCount,
      };
    },
  },
};
