import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Counter } from '../models/Counter.js';
import { WorkflowRun } from '../models/WorkflowRun.js';
import { Approval } from '../models/Approval.js';
import { AuditLog } from '../models/AuditLog.js';
import { RoleRequest } from '../models/RoleRequest.js';
import { Notification } from '../models/Notification.js';

export const DEMO_ROLES = ['Admin', 'Manager', 'Member'];

const demoAccounts = {
  Admin: { name: 'Demo Administrator', email: 'evaluator.admin@demo.webintentos.local', role: 'Admin', jobTitle: 'Evaluator Administrator', department: 'Demo Governance' },
  Manager: { name: 'Demo Manager', email: 'evaluator.manager@demo.webintentos.local', role: 'Manager', jobTitle: 'Evaluator Delivery Manager', department: 'Demo Operations' },
  Member: { name: 'Demo Member', email: 'evaluator.member@demo.webintentos.local', role: 'Member', jobTitle: 'Evaluator Product Engineer', department: 'Demo Engineering' },
};

export function getDemoWorkspaceId() {
  return env.demoWorkspaceId;
}

export function isDemoUser(user) {
  return Boolean(user?.isDemo) && user?.workspaceId === getDemoWorkspaceId();
}

export async function resetDemoWorkspace() {
  const workspaceId = getDemoWorkspaceId();

  await Promise.all([
    Approval.deleteMany({ workspaceId, isDemo: true }),
    WorkflowRun.deleteMany({ workspaceId, isDemo: true }),
    AuditLog.deleteMany({ workspaceId, isDemo: true }),
    Task.deleteMany({ workspaceId, isDemo: true }),
    Project.deleteMany({ workspaceId, isDemo: true }),
    Notification.deleteMany({ workspaceId, isDemo: true }),
    RoleRequest.deleteMany({ workspaceId, isDemo: true }),
  ]);
  await User.deleteMany({ isDemo: true, workspaceId });

  const inaccessiblePassword = `Demo-${workspaceId}-${crypto.randomBytes(48).toString('base64url')}`;
  const passwordHash = await bcrypt.hash(inaccessiblePassword, 12);
  const users = {};
  for (const role of DEMO_ROLES) {
    const blueprint = demoAccounts[role];
    users[role] = await User.create({
      ...blueprint,
      passwordHash,
      authProviders: ['password'],
      status: 'active',
      isDemo: true,
      workspaceId,
    });
  }

  const now = new Date();
  const day = 24 * 60 * 60 * 1000;
  const projects = await Project.insertMany([
    {
      name: 'Evaluator Launch Workspace',
      description: 'A self-contained hackathon demo workspace for testing role permissions and AI-assisted operations.',
      ownerId: users.Admin._id,
      members: [users.Admin._id, users.Manager._id, users.Member._id],
      priority: 'high', status: 'active', startDate: new Date(now.getTime() - 45 * day), deadline: new Date(now.getTime() + 14 * day), progress: 48,
      isDemo: true, workspaceId,
    },
    {
      name: 'Demo Approval Lab',
      description: 'Realistic project for testing approval-gated assignments and status changes.',
      ownerId: users.Manager._id,
      members: [users.Manager._id, users.Member._id],
      priority: 'critical', status: 'active', startDate: new Date(now.getTime() - 30 * day), deadline: new Date(now.getTime() + 7 * day), progress: 35,
      isDemo: true, workspaceId,
    },
  ]);

  const counter = await Counter.findById('taskNumber');
  let nextTaskNumber = (counter?.seq || 0) + 1;
  const taskBlueprints = [
    { title: 'Verify evaluator dashboard metrics', project: projects[0], assignee: users.Member, creator: users.Manager, priority: 'high', status: 'In Progress', dueOffset: -2, description: 'Confirm live project, task, and approval metrics.' },
    { title: 'Review demo role permissions', project: projects[0], assignee: users.Member, creator: users.Admin, priority: 'urgent', status: 'Todo', dueOffset: -1, description: 'Test member, manager, and admin authorization boundaries.' },
    { title: 'Prepare approval-center walkthrough', project: projects[1], assignee: users.Member, creator: users.Manager, priority: 'medium', status: 'Blocked', dueOffset: 3, description: 'Document the approval lifecycle with a realistic task reassignment.' },
  ];

  const tasks = await Task.insertMany(taskBlueprints.map((item) => ({
    taskNumber: nextTaskNumber++,
    title: item.title,
    description: item.description,
    projectId: item.project._id,
    assignedTo: item.assignee._id,
    createdBy: item.creator._id,
    priority: item.priority,
    status: item.status,
    dueDate: new Date(now.getTime() + item.dueOffset * day),
    isDemo: true,
    workspaceId,
  })));

  await Counter.findByIdAndUpdate('taskNumber', { $set: { seq: nextTaskNumber - 1 } }, { upsert: true });

  const workflow = await WorkflowRun.create({
    userId: users.Manager._id,
    originalCommand: 'Analyze the evaluator demo workload',
    interpretedIntent: { intent: 'analyze_team_workload', requiresConfirmation: false },
    executionPlan: { summary: 'Demonstrate AI workload analytics' },
    steps: [],
    currentStage: 'Completed', status: 'completed', requiresApproval: false,
    dynamicUiType: 'team_workload', finalResult: { summary: 'Demo workload analysis completed.' }, executedOnce: true,
    isDemo: true, workspaceId,
  });

  const approvalWorkflow = await WorkflowRun.create({
    userId: users.Manager._id,
    originalCommand: 'Assign the overdue evaluator task to the Demo Member',
    interpretedIntent: { intent: 'assign_task', requiresConfirmation: true },
    executionPlan: { summary: 'Reassign a demo task after human approval' },
    steps: [{ stepIndex: 0, stage: 'Awaiting Approval', name: 'Approval Required', description: 'Human approval is required', status: 'awaiting_approval', startedAt: now }],
    currentStage: 'Awaiting Approval', status: 'awaiting_approval', requiresApproval: true,
    dynamicUiType: 'approval_required', isDemo: true, workspaceId,
  });

  await Approval.create({
    workflowId: approvalWorkflow._id,
    requestedBy: users.Manager._id,
    proposedAction: `Assign Task #${tasks[0].taskNumber} to ${users.Member.name}`,
    tool: 'assignTask',
    actionArguments: { taskId: tasks[0]._id.toString(), taskNumber: tasks[0].taskNumber, assigneeId: users.Member._id.toString(), assigneeName: users.Member.name },
    summary: { taskNumber: tasks[0].taskNumber, taskTitle: tasks[0].title, proposedAssignee: users.Member.name, projectName: projects[0].name },
    targetModel: 'Task', targetId: tasks[0]._id,
    targetSnapshot: { assignedTo: users.Member._id.toString(), status: tasks[0].status, updatedAt: now.toISOString() },
    reason: 'Demo approval workflow for evaluator testing.', permissionStatus: 'authorized', status: 'pending',
    isDemo: true, workspaceId,
  });

  await AuditLog.insertMany([
    { userId: users.Manager._id, workflowId: workflow._id, action: 'demo.seed', originalCommand: 'Reset demo workspace', detectedIntent: 'demo_workspace', resultSummary: 'Demo workspace initialized with realistic data.', status: 'success', isDemo: true, workspaceId },
    { userId: users.Manager._id, workflowId: approvalWorkflow._id, action: 'assignTask', originalCommand: 'Assign the overdue evaluator task to the Demo Member', detectedIntent: 'assign_task', resultSummary: `Pending approval for Task #${tasks[0].taskNumber}.`, status: 'pending_approval', isDemo: true, workspaceId },
  ]);

  return { users: DEMO_ROLES.length, projects: projects.length, tasks: tasks.length, approvals: 1 };
}

export async function ensureDemoWorkspace() {
  const workspaceId = getDemoWorkspaceId();
  const emailByRole = {
    Admin: 'evaluator.admin@demo.webintentos.local',
    Manager: 'evaluator.manager@demo.webintentos.local',
    Member: 'evaluator.member@demo.webintentos.local',
  };

  const accounts = await Promise.all(DEMO_ROLES.map((role) =>
    User.findOne({ email: emailByRole[role], role, isDemo: true, workspaceId, status: 'active' })
 ));

  if (accounts.some((account) => !account)) {
    await resetDemoWorkspace();
  }
}
