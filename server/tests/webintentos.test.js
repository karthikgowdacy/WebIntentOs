import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import http from 'http';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { io as ioClient } from '../../client/node_modules/socket.io-client/build/esm/index.js';
import { createApp } from '../src/app.js';
import { attachSocketServer } from '../src/config/socket.js';
import { connectDB, redactMongoUri } from '../src/config/db.js';
import { seedDatabase } from '../src/seed/seedData.js';
import { Task } from '../src/models/Task.js';
import { Project } from '../src/models/Project.js';
import { User } from '../src/models/User.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { RoleRequest } from '../src/models/RoleRequest.js';
import { Notification } from '../src/models/Notification.js';
import { resetDemoWorkspace } from '../src/services/demoSeedService.js';
import { Product } from '../src/models/Product.js';
import { Payment } from '../src/models/Payment.js';

let mongod;
let app;
let adminToken;
let managerToken;
let memberToken;
let rahulId;

async function loginAs(email) {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email, password: 'WebIntent@2026' });
  expect(res.status).toBe(200);
  return { token: res.body.data.token, user: res.body.data.user };
}

describe('WebIntentOS End-to-End Backend & AI Workflow Tests', () => {
  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    app = createApp();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
  });

  beforeEach(async () => {
    app.set('geminiClientOverride', null);
    await seedDatabase({ reset: true });
    const adminLogin = await loginAs('aarav.admin@webintentos.dev');
    const managerLogin = await loginAs('priya.manager@webintentos.dev');
    const memberLogin = await loginAs('rahul@webintentos.dev');
    adminToken = adminLogin.token;
    managerToken = managerLogin.token;
    memberToken = memberLogin.token;
    rahulId = memberLogin.user._id;
  });

  it('1 & 2. Registration enforces password validation, hashes passwords, and issues JWT on login', async () => {
    const weakRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Test User', email: 'weak@webintentos.dev', password: 'weak' });
    expect(weakRes.status).toBe(400);

    const regRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Arjun Test', email: 'arjun.test@webintentos.dev', password: 'SecurePass123' });
    expect(regRes.status).toBe(201);
    expect(regRes.body.data.user.role).toBe('Member');
    expect(regRes.body.data.user.passwordHash).toBeUndefined();
    expect(regRes.body.data.token).toBeTruthy();

    const dbUser = await User.findOne({ email: 'arjun.test@webintentos.dev' }).select('+passwordHash');
    expect(dbUser.passwordHash).not.toBe('SecurePass123');

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${regRes.body.data.token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('arjun.test@webintentos.dev');
  });

  it('3. Enforces RBAC across Admin, Manager, and Member roles on REST APIs', async () => {
    const memberCreateProj = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ name: 'Unauthorized Project', deadline: new Date(Date.now() + 86400000) });
    expect(memberCreateProj.status).toBe(403);

    const alpha = await Project.findOne({ name: 'Project Alpha' });
    const managerDeleteProj = await request(app)
      .delete(`/api/projects/${alpha._id}`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(managerDeleteProj.status).toBe(403);

    const stillExists = await Project.findById(alpha._id);
    expect(stillExists).not.toBeNull();
  });

  it('4, 5 & 6. Uses Gemini structured output mock to interpret intent, generate workflow, and retrieve real MongoDB overdue tasks', async () => {
    app.set('geminiClientOverride', {
      getGenerativeModel: () => ({
        generateContent: async () => ({
          response: {
            text: () =>
              JSON.stringify({
                intent: 'find_overdue_tasks',
                summary: 'Retrieve all overdue tasks and responsible employees',
                entities: { scope: 'all' },
                actions: [
                  {
                    tool: 'getOverdueTasks',
                    arguments: { scope: 'all' },
                    description: 'Query overdue tasks from MongoDB',
                  },
                ],
                requiresConfirmation: false,
                needsClarification: false,
                clarificationQuestion: null,
                unsupported: false,
                unsupportedReason: null,
              }),
          },
        }),
      }),
    });

    const planRes = await request(app)
      .post('/api/intent/plan')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ command: 'Find all overdue tasks.' });
    expect(planRes.status).toBe(201);
    expect(planRes.body.data.interpretationSource).toBe('gemini');
    expect(planRes.body.data.status).toBe('planned');

    const execRes = await request(app)
      .post(`/api/workflows/${planRes.body.data._id}/execute`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(execRes.status).toBe(200);
    expect(execRes.body.data.status).toBe('completed');
    expect(execRes.body.data.finalResult.totalOverdue).toBeGreaterThan(0);
    expect(execRes.body.data.finalResult.responsibleEmployees.length).toBeGreaterThan(0);
  });

  it('7, 8 & 9. Assigns Task 15 to Rahul and marks Task 15 completed via Approval Center with MongoDB verification', async () => {
    // Assign task 15 to Rahul (using deterministic fallback mode)
    const planAssign = await request(app)
      .post('/api/intent/plan')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ command: 'Assign task 15 to Rahul.', allowFallback: true });
    expect(planAssign.status).toBe(201);
    expect(planAssign.body.data.requiresApproval).toBe(true);

    const execAssign = await request(app)
      .post(`/api/workflows/${planAssign.body.data._id}/execute`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(execAssign.status).toBe(200);
    expect(execAssign.body.data.status).toBe('awaiting_approval');

    const approvalsRes = await request(app)
      .get('/api/approvals?status=pending')
      .set('Authorization', `Bearer ${adminToken}`);
    const approval = approvalsRes.body.data.find(
      (a) => (a.workflowId?._id || a.workflowId) === planAssign.body.data._id
    );
    expect(approval).toBeTruthy();

    const approveRes = await request(app)
      .post(`/api/approvals/${approval._id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.workflow.status).toBe('completed');

    // Verify actual MongoDB record updated
    const task15 = await Task.findOne({ taskNumber: 15 });
    expect(task15.assignedTo.toString()).toBe(rahulId);

    // Mark task 15 completed (Rahul himself is now assignee and can mark his own task completed!)
    const planComplete = await request(app)
      .post('/api/intent/plan')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ command: 'Mark task 15 as completed.', allowFallback: true });
    expect(planComplete.status).toBe(201);

    const execComplete = await request(app)
      .post(`/api/workflows/${planComplete.body.data._id}/execute`)
      .set('Authorization', `Bearer ${memberToken}`);
    expect(execComplete.status).toBe(200);
    expect(execComplete.body.data.status).toBe('awaiting_approval');

    const memberApprovals = await request(app)
      .get('/api/approvals?status=pending')
      .set('Authorization', `Bearer ${memberToken}`);
    const completeApproval = memberApprovals.body.data.find(
      (a) => (a.workflowId?._id || a.workflowId) === planComplete.body.data._id
    );
    const approveComplete = await request(app)
      .post(`/api/approvals/${completeApproval._id}/approve`)
      .set('Authorization', `Bearer ${memberToken}`);
    expect(approveComplete.status).toBe(200);

    const updatedTask15 = await Task.findOne({ taskNumber: 15 });
    expect(updatedTask15.status).toBe('Completed');
  });

  it('9b. Rejects stale approval if task is modified before approval', async () => {
    const plan = await request(app)
      .post('/api/intent/plan')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ command: 'Assign task 15 to Rahul.', allowFallback: true });
    await request(app)
      .post(`/api/workflows/${plan.body.data._id}/execute`)
      .set('Authorization', `Bearer ${adminToken}`);

    // Mutate task 15 directly in DB to make the approval snapshot stale
    await Task.findOneAndUpdate({ taskNumber: 15 }, { status: 'Blocked' });

    const approvalsRes = await request(app)
      .get('/api/approvals?status=pending')
      .set('Authorization', `Bearer ${adminToken}`);
    const approval = approvalsRes.body.data.find(
      (a) => (a.workflowId?._id || a.workflowId) === plan.body.data._id
    );

    const staleRes = await request(app)
      .post(`/api/approvals/${approval._id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(staleRes.status).toBe(409);
    expect(staleRes.body.error.code).toBe('STALE_APPROVAL');
  });

  it('10. Blocks unauthorized AI actions (Member attempting to delete Project Alpha) without modifying DB', async () => {
    const plan = await request(app)
      .post('/api/intent/plan')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ command: 'Delete project Alpha.', allowFallback: true });
    expect(plan.status).toBe(201);

    const exec = await request(app)
      .post(`/api/workflows/${plan.body.data._id}/execute`)
      .set('Authorization', `Bearer ${memberToken}`);
    expect(exec.status).toBe(403);

    const alpha = await Project.findOne({ name: 'Project Alpha' });
    expect(alpha).not.toBeNull();

    const deniedAudit = await AuditLog.findOne({ workflowId: plan.body.data._id, status: 'denied' });
    expect(deniedAudit).not.toBeNull();
  });

  it('11. Handles invalid employee gracefully and suggests valid active employees', async () => {
    const plan = await request(app)
      .post('/api/intent/plan')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ command: 'Assign task 20 to NonExistentPerson', allowFallback: true });
    expect(plan.status).toBe(201);

    const exec = await request(app)
      .post(`/api/workflows/${plan.body.data._id}/execute`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(exec.status).toBe(404);
    expect(exec.body.error.code).toBe('EMPLOYEE_NOT_FOUND');
    expect(exec.body.error.details.availableEmployees.length).toBeGreaterThan(0);
  });

  it('12. Handles Gemini API unavailability explicitly with 503 GEMINI_UNAVAILABLE', async () => {
    app.set('geminiClientOverride', {
      getGenerativeModel: () => ({
        generateContent: async () => {
          throw new Error('Upstream Gemini 503 Service Unavailable');
        },
      }),
    });

    const res = await request(app)
      .post('/api/intent/plan')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ command: 'Find all overdue tasks.', allowFallback: false });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('GEMINI_UNAVAILABLE');
    expect(res.body.error.details.canUseFallback).toBe(true);
  });

  it('13. Handles Database failure gracefully via centralized error handler', async () => {
    await mongoose.disconnect();
    const res = await request(app)
      .get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.data.database).toBe('disconnected');

    // Reconnect for remaining tests
    await mongoose.connect(mongod.getUri());
  });

  it('14 & 15. Records workflow history & audit logs and prevents duplicate execution / duplicate approval', async () => {
    const plan = await request(app)
      .post('/api/intent/plan')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ command: 'Analyze team workload.', allowFallback: true });
    const wfId = plan.body.data._id;

    const firstExec = await request(app)
      .post(`/api/workflows/${wfId}/execute`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(firstExec.status).toBe(200);

    const dupExec = await request(app)
      .post(`/api/workflows/${wfId}/execute`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(dupExec.status).toBe(409);
    expect(dupExec.body.error.code).toBe('DUPLICATE_EXECUTION');

    // Duplicate approval check
    const planWrite = await request(app)
      .post('/api/intent/plan')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ command: 'Assign task 15 to Rahul.', allowFallback: true });
    await request(app)
      .post(`/api/workflows/${planWrite.body.data._id}/execute`)
      .set('Authorization', `Bearer ${adminToken}`);

    const approvalsRes = await request(app)
      .get('/api/approvals?status=pending')
      .set('Authorization', `Bearer ${adminToken}`);
    const approval = approvalsRes.body.data.find(
      (a) => (a.workflowId?._id || a.workflowId) === planWrite.body.data._id
    );

    const firstApprove = await request(app)
      .post(`/api/approvals/${approval._id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(firstApprove.status).toBe(200);

    const dupApprove = await request(app)
      .post(`/api/approvals/${approval._id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dupApprove.status).toBe(409);
    expect(dupApprove.body.error.code).toBe('DUPLICATE_APPROVAL');

    const auditRes = await request(app)
      .get('/api/audit')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.data.length).toBeGreaterThan(2);

    const wfListRes = await request(app)
      .get('/api/workflows')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(wfListRes.status).toBe(200);
    expect(wfListRes.body.data.length).toBeGreaterThan(1);
  });

  it('16. Multi-step end-to-end workflow: Find overdue -> assign most urgent to Rahul -> generate priority report', async () => {
    const plan = await request(app)
      .post('/api/intent/plan')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        command:
          'Find all overdue tasks, identify the employees responsible, assign the most urgent task to Rahul, and generate a priority report.',
        allowFallback: true,
      });
    expect(plan.status).toBe(201);
    expect(plan.body.data.executionPlan.steps.length).toBe(3);

    const exec = await request(app)
      .post(`/api/workflows/${plan.body.data._id}/execute`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(exec.status).toBe(200);
    expect(exec.body.data.status).toBe('awaiting_approval');

    const approvalsRes = await request(app)
      .get('/api/approvals?status=pending')
      .set('Authorization', `Bearer ${adminToken}`);
    const approval = approvalsRes.body.data.find(
      (a) => (a.workflowId?._id || a.workflowId) === plan.body.data._id
    );
    expect(approval).toBeTruthy();

    const approved = await request(app)
      .post(`/api/approvals/${approval._id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(approved.status).toBe(200);
    expect(approved.body.data.workflow.status).toBe('completed');
    expect(approved.body.data.workflow.finalResult.executedAction.verified).toBe(true);
    expect(approved.body.data.workflow.finalResult.postSteps[0].tool).toBe('generateReport');
  });

  it('17. Executes remaining sample commands: weekly report, my pending tasks, and Admin delete project Alpha', async () => {
    // Weekly report
    const reportPlan = await request(app)
      .post('/api/intent/plan')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ command: 'Generate a weekly project report.', allowFallback: true });
    const reportExec = await request(app)
      .post(`/api/workflows/${reportPlan.body.data._id}/execute`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(reportExec.status).toBe(200);
    expect(reportExec.body.data.finalResult.reportTitle).toContain('Weekly');
    expect(reportExec.body.data.finalResult.metrics.totalProjects).toBe(2); // Priya (Manager) owns/is member of 2 projects

    // Show my pending tasks (Rahul)
    const myPlan = await request(app)
      .post('/api/intent/plan')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ command: 'Show my pending tasks.', allowFallback: true });
    const myExec = await request(app)
      .post(`/api/workflows/${myPlan.body.data._id}/execute`)
      .set('Authorization', `Bearer ${memberToken}`);
    expect(myExec.status).toBe(200);
    expect(myExec.body.data.finalResult.tasks.every((t) => t.status !== 'Completed')).toBe(true);

    // Admin deletes Project Alpha with explicit approval
    const delPlan = await request(app)
      .post('/api/intent/plan')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ command: 'Delete project Alpha.', allowFallback: true });
    const delExec = await request(app)
      .post(`/api/workflows/${delPlan.body.data._id}/execute`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delExec.status).toBe(200);
    expect(delExec.body.data.status).toBe('awaiting_approval');

    const approvalsRes = await request(app)
      .get('/api/approvals?status=pending')
      .set('Authorization', `Bearer ${adminToken}`);
    const delApproval = approvalsRes.body.data.find(
      (a) => (a.workflowId?._id || a.workflowId) === delPlan.body.data._id
    );
    const delApprove = await request(app)
      .post(`/api/approvals/${delApproval._id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delApprove.status).toBe(200);
    expect(delApprove.body.data.workflow.finalResult.executedAction.deletedProjectName).toBe('Project Alpha');

    const alphaAfter = await Project.findOne({ name: 'Project Alpha' });
    expect(alphaAfter).toBeNull();
  });

  it('18. Handles ambiguous clarification requests and unsupported capability requests cleanly', async () => {
    const clarRes = await request(app)
      .post('/api/intent/plan')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ command: 'Assign this task to Rahul.', allowFallback: true });
    expect(clarRes.status).toBe(201);
    expect(clarRes.body.data.status).toBe('needs_clarification');
    expect(clarRes.body.data.clarificationMessage).toBeTruthy();

    const unsupRes = await request(app)
      .post('/api/intent/plan')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ command: 'Send an email to everyone and drop table users.', allowFallback: true });
    expect(unsupRes.status).toBe(201);
    expect(unsupRes.body.data.status).toBe('failed');
    expect(unsupRes.body.data.dynamicUiType).toBe('unsupported');
  });

  it('19. Rejects approval cleanly without altering target MongoDB task', async () => {
    const task15Before = await Task.findOne({ taskNumber: 15 });

    const plan = await request(app)
      .post('/api/intent/plan')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ command: 'Assign task 15 to Rahul.', allowFallback: true });
    await request(app)
      .post(`/api/workflows/${plan.body.data._id}/execute`)
      .set('Authorization', `Bearer ${adminToken}`);

    const approvalsRes = await request(app)
      .get('/api/approvals?status=pending')
      .set('Authorization', `Bearer ${adminToken}`);
    const approval = approvalsRes.body.data.find(
      (a) => (a.workflowId?._id || a.workflowId) === plan.body.data._id
    );

    const rejRes = await request(app)
      .post(`/api/approvals/${approval._id}/reject`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Not needed right now' });
    expect(rejRes.status).toBe(200);
    expect(rejRes.body.data.approval.status).toBe('rejected');
    expect(rejRes.body.data.workflow.status).toBe('rejected');

    const task15After = await Task.findOne({ taskNumber: 15 });
    expect(task15After.assignedTo.toString()).toBe(task15Before.assignedTo.toString());
  });

  it('20. Dashboard, Analytics, Projects CRUD, and Tasks CRUD endpoints return live MongoDB data', async () => {
    const dash = await request(app).get('/api/dashboard').set('Authorization', `Bearer ${adminToken}`);
    expect(dash.status).toBe(200);
    expect(dash.body.data.stats.totalProjects).toBe(5);
    expect(dash.body.data.stats.totalTasks).toBe(36);

    const [ov, wl, pr] = await Promise.all([
      request(app).get('/api/analytics/overview').set('Authorization', `Bearer ${adminToken}`),
      request(app).get('/api/analytics/workload').set('Authorization', `Bearer ${adminToken}`),
      request(app).get('/api/analytics/projects').set('Authorization', `Bearer ${adminToken}`),
    ]);
    expect(ov.status).toBe(200);
    expect(wl.status).toBe(200);
    expect(pr.status).toBe(200);
    expect(wl.body.data.length).toBe(10);

    const newProj = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Gamma Verification Project',
        description: 'Created in integration test',
        priority: 'high',
        deadline: new Date(Date.now() + 15 * 86400000),
      });
    expect(newProj.status).toBe(201);

    const newTask = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        title: 'Verify Gamma integration',
        projectId: newProj.body.data._id,
        assignedTo: rahulId,
        priority: 'urgent',
        dueDate: new Date(Date.now() + 5 * 86400000),
      });
    expect(newTask.status).toBe(201);
    expect(newTask.body.data.taskNumber).toBe(37);
  });

  it('21. Safely escapes search regex input, parses fenced Gemini JSON, and identifies most delayed project', async () => {
    const safeSearchTasks = await request(app)
      .get('/api/tasks?search=[unclosed(regex')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(safeSearchTasks.status).toBe(200);

    const safeSearchProj = await request(app)
      .get('/api/projects?search=(.*+')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(safeSearchProj.status).toBe(200);

    // Mock Gemini returning markdown-fenced JSON for "Identify the most delayed project."
    app.set('geminiClientOverride', {
      getGenerativeModel: () => ({
        generateContent: async () => ({
          response: {
            text: () =>
              '```json\n{"intent":"identify_delayed_project","summary":"Identify delayed projects","entities":{"status":"delayed"},"actions":[{"tool":"getProjectDetails","arguments":{"status":"delayed"},"description":"Analyze delayed projects"}],"requiresConfirmation":false,"needsClarification":false,"clarificationQuestion":null,"unsupported":false,"unsupportedReason":null}\n```',
          },
        }),
      }),
    });

    const plan = await request(app)
      .post('/api/intent/plan')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ command: 'Identify the most delayed project.' });
    expect(plan.status).toBe(201);
    expect(plan.body.data.interpretationSource).toBe('gemini');

    const exec = await request(app)
      .post(`/api/workflows/${plan.body.data._id}/execute`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(exec.status).toBe(200);
    expect(exec.body.data.finalResult.mostDelayedProject.name).toBe('Project Alpha');
  });

  it('22. Socket.IO rejects missing/invalid JWT handshakes and accepts authenticated JWT clients', async () => {
    const httpServer = http.createServer(app);
    const io = attachSocketServer(httpServer);

    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const port = httpServer.address().port;
    const url = `http://127.0.0.1:${port}`;

    try {
      // Unauthenticated handshake must fail
      const noAuthErr = await new Promise((resolve) => {
        const s = ioClient(url, { transports: ['websocket'], reconnection: false });
        s.on('connect_error', (err) => {
          s.close();
          resolve(err.message);
        });
      });
      expect(noAuthErr).toContain('Authentication token required');

      // Invalid JWT handshake must fail
      const badAuthErr = await new Promise((resolve) => {
        const s = ioClient(url, {
          auth: { token: 'invalid.jwt.token' },
          transports: ['websocket'],
          reconnection: false,
        });
        s.on('connect_error', (err) => {
          s.close();
          resolve(err.message);
        });
      });
      expect(badAuthErr).toContain('Invalid or expired WebSocket authentication token');

      // Valid JWT handshake must connect
      const connectedId = await new Promise((resolve, reject) => {
        const s = ioClient(url, {
          auth: { token: adminToken },
          transports: ['websocket'],
          reconnection: false,
        });
        s.on('connect', () => {
          const id = s.id;
          s.close();
          resolve(id);
        });
        s.on('connect_error', (err) => {
          s.close();
          reject(err);
        });
      });
      expect(connectedId).toBeTruthy();
    } finally {
      io.close();
      httpServer.close();
    }
  });

  it('23. Enforces MONGODB_URI in development/production runtime and redacts credentials safely', async () => {
    await mongoose.disconnect();

    await expect(
      connectDB({ uriOverride: '', nodeEnvOverride: 'development', useInMemoryOverride: false })
    ).rejects.toThrow(/MONGODB_URI is required/i);

    await expect(
      connectDB({ uriOverride: '', nodeEnvOverride: 'development', useInMemoryOverride: true })
    ).rejects.toThrow(/USE_IN_MEMORY_DB is only permitted when NODE_ENV=test/i);

    await expect(
      connectDB({ uriOverride: 'invalid-uri', nodeEnvOverride: 'production', useInMemoryOverride: false })
    ).rejects.toThrow(/Invalid MONGODB_URI format/i);

    expect(
      redactMongoUri('mongodb+srv://dbadmin:SuperSecretPass@cluster0.xyz.mongodb.net/webintentos')
    ).toBe('mongodb+srv://***:***@cluster0.xyz.mongodb.net/webintentos');

    await mongoose.connect(mongod.getUri());
  });

  it('Google OAuth creates, links, and reuses verified Google accounts securely', async () => {
    app.set('googleOAuthOverride', {
      client: {
        generateAuthUrl: ({ state }) => `https://accounts.google.test/authorize?state=${state}&redirect_uri=test`,
        getToken: async () => ({
          tokens: { id_token: 'mock-google-id-token' },
        }),
        verifyIdToken: async () => ({
          getPayload: () => ({
            sub: 'google-12345',
            email: 'google.member@webintentos.dev',
            email_verified: true,
            name: 'Google Member',
          }),
        }),
      },
    });

    const start = await request(app).get('/api/auth/google');
    expect(start.status).toBe(302);
    expect(start.headers.location).toContain('accounts.google.test/authorize');

    const setCookie = start.headers['set-cookie']?.[0] || '';
    const stateMatch = setCookie.match(/webintentos_oauth_state=([^;]+)/);
    expect(stateMatch).toBeTruthy();
    const state = decodeURIComponent(stateMatch[1]);

    const callback = await request(app)
      .get(`/api/auth/google/callback?code=mock-auth-code&state=${state}`)
      .set('Cookie', `webintentos_oauth_state=${encodeURIComponent(state)}`);
    expect(callback.status).toBe(302);
    expect(callback.headers.location).toContain('/auth/google/callback?code=');

    const completionCode = new URL(callback.headers.location).searchParams.get('code');
    const complete = await request(app)
      .post('/api/auth/google/complete')
      .send({ code: completionCode });
    expect(complete.status).toBe(200);
    expect(complete.body.data.token).toBeTruthy();
    expect(complete.body.data.user.role).toBe('Member');

    const googleUser = await User.findOne({ googleId: 'google-12345' });
    expect(googleUser).toBeTruthy();
    expect(googleUser.authProviders).toContain('google');

    const replay = await request(app)
      .post('/api/auth/google/complete')
      .send({ code: completionCode });
    expect(replay.status).toBe(400);
  });

  it('Supports role requests and prevents unauthorized role changes', async () => {
    const adminLogin = await loginAs('aarav.admin@webintentos.dev');
    const memberLogin = await loginAs('rahul@webintentos.dev');

    const submitted = await request(app)
      .post('/api/role-requests/request')
      .set('Authorization', `Bearer ${memberLogin.token}`)
      .send({ reason: 'I need Manager access to coordinate delivery operations.' });
    expect(submitted.status).toBe(201);

    const duplicate = await request(app)
      .post('/api/role-requests/request')
      .set('Authorization', `Bearer ${memberLogin.token}`)
      .send({ reason: 'This should be rejected as duplicate.' });
    expect(duplicate.status).toBe(409);

    const approved = await request(app)
      .post(`/api/role-requests/${submitted.body.data._id}/approve`)
      .set('Authorization', `Bearer ${adminLogin.token}`)
      .send({ adminComment: 'Approved based on delivery responsibilities.' });
    expect(approved.status).toBe(200);

    const freshLogin = await loginAs('rahul@webintentos.dev');
    expect(freshLogin.user.role).toBe('Manager');

    const approvedNotification = await Notification.findOne({
      userId: memberLogin.user._id,
      type: 'role_request_approved',
    });
    expect(approvedNotification).toBeTruthy();

    const approveAudit = await AuditLog.findOne({ action: 'roleRequest.approve' });
    expect(approveAudit).toBeTruthy();

    const secondMember = await loginAs('ananya@webintentos.dev');
    const rejectedSubmit = await request(app)
      .post('/api/role-requests/request')
      .set('Authorization', `Bearer ${secondMember.token}`)
      .send({ reason: 'I want to manage the frontend delivery team.' });
    expect(rejectedSubmit.status).toBe(201);

    const rejected = await request(app)
      .post(`/api/role-requests/${rejectedSubmit.body.data._id}/reject`)
      .set('Authorization', `Bearer ${adminLogin.token}`)
      .send({ adminComment: 'Not enough management experience yet.' });
    expect(rejected.status).toBe(200);

    const rejectedUser = await User.findById(secondMember.user._id);
    expect(rejectedUser.role).toBe('Member');

    const memberApprove = await request(app)
      .post(`/api/role-requests/${rejectedSubmit.body.data._id}/approve`)
      .set('Authorization', `Bearer ${secondMember.token}`)
      .send({ adminComment: 'Unauthorized approval attempt.' });
    expect(memberApprove.status).toBe(403);

    const managerApprove = await request(app)
      .post(`/api/role-requests/${rejectedSubmit.body.data._id}/approve`)
      .set('Authorization', `Bearer ${freshLogin.token}`)
      .send({ adminComment: 'Unauthorized manager approval attempt.' });
    expect(managerApprove.status).toBe(403);

    const directAdminChange = await request(app)
      .patch(`/api/users/${secondMember.user._id}/role`)
      .set('Authorization', `Bearer ${adminLogin.token}`)
      .send({ role: 'Admin' });
    expect(directAdminChange.status).toBe(403);

    const roleRequestId = submitted.body.data._id;
    const selfApprove = await request(app)
      .post(`/api/role-requests/${roleRequestId}/approve`)
      .set('Authorization', `Bearer ${adminLogin.token}`)
      .send({ adminComment: 'Already reviewed.' });
    expect(selfApprove.status).toBe(409);
  });

  it('Handles official SNH-WD-05 product, payment, and report scenarios', async () => {
    await Product.insertMany([
      { name: 'UltraBook Pro 14', sku: 'TEST-LAP-1', category: 'Laptop', price: 89999, currency: 'INR', specifications: { memory: '16GB', storage: '512GB SSD' }, rating: 4.6, inStock: true, isDemo: false, workspaceId: null },
      { name: 'Nova Gamer 16', sku: 'TEST-LAP-2', category: 'Laptop', price: 119999, currency: 'INR', specifications: { memory: '32GB', storage: '1TB SSD' }, rating: 4.7, inStock: true, isDemo: false, workspaceId: null },
      { name: 'AirLite 13', sku: 'TEST-LAP-3', category: 'Laptop', price: 72999, currency: 'INR', specifications: { memory: '16GB', storage: '512GB SSD' }, rating: 4.4, inStock: true, isDemo: false, workspaceId: null },
    ]);

    await Payment.create({
      transactionId: 'TXN-TEST-FAILED-0001', amount: 4599, currency: 'INR', status: 'failed',
      paymentMethod: 'Visa ending 4242', initiatedAt: new Date(Date.now() - 86400000),
      failureCode: 'INSUFFICIENT_FUNDS', failureMessage: 'Issuer declined the payment because of insufficient funds.',
      isDemo: false, workspaceId: null,
    });

    const missingPayment = await request(app)
      .post('/api/intent/plan')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ command: 'Find why this payment failed.', allowFallback: true });
    expect(missingPayment.status).toBe(201);
    expect(missingPayment.body.data.status).toBe('needs_clarification');

    const paymentPlan = await request(app)
      .post('/api/intent/plan')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ command: 'Investigate payment TXN-TEST-FAILED-0001.', allowFallback: true });
    expect(paymentPlan.status).toBe(201);
    const paymentExec = await request(app)
      .post(`/api/workflows/${paymentPlan.body.data._id}/execute`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(paymentExec.status).toBe(200);
    expect(paymentExec.body.data.status).toBe('completed');
    expect(paymentExec.body.data.finalResult.confirmedCause).toContain('INSUFFICIENT_FUNDS');

    const comparePlan = await request(app)
      .post('/api/intent/plan')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ command: 'Compare "UltraBook Pro 14", "Nova Gamer 16", and "AirLite 13".', allowFallback: true });
    expect(comparePlan.status).toBe(201);
    const compareExec = await request(app)
      .post(`/api/workflows/${comparePlan.body.data._id}/execute`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(compareExec.status).toBe(200);
    expect(compareExec.body.data.finalResult.count).toBe(3);

    const reportPlan = await request(app)
      .post('/api/intent/plan')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ command: 'Prepare a project report using last month data.', allowFallback: true });
    expect(reportPlan.status).toBe(201);
    const reportExec = await request(app)
      .post(`/api/workflows/${reportPlan.body.data._id}/execute`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(reportExec.status).toBe(200);
    expect(reportExec.body.data.status).toBe('completed');
    expect(reportExec.body.data.finalResult.primary?.verified || reportExec.body.data.finalResult.verified).toBe(true);
  });

  it('Provides isolated evaluator demo roles and protects demo reset', async () => {
    const roleLogins = {};
    for (const role of ['Admin', 'Manager', 'Member']) {
      const login = await request(app).post('/api/auth/demo/login').send({ role });
      expect(login.status).toBe(200);
      expect(login.body.data.user.role).toBe(role);
      expect(login.body.data.user.isDemo).toBe(true);
      roleLogins[role] = login.body.data.token;
    }

    const memberProjects = await request(app)
      .get('/api/projects')
      .set('Authorization', `Bearer ${roleLogins.Member}`);
    expect(memberProjects.status).toBe(200);
    expect(memberProjects.body.data.every((p) => p.isDemo)).toBe(true);

    const memberCreate = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${roleLogins.Member}`)
      .send({ name: 'Unauthorized Demo Project', deadline: new Date(Date.now() + 86400000) });
    expect(memberCreate.status).toBe(403);

    const memberReset = await request(app)
      .post('/api/auth/demo/reset')
      .set('Authorization', `Bearer ${roleLogins.Member}`);
    expect(memberReset.status).toBe(403);
  });

  it('Serves demo login from the /api/auth mount prefix', async () => {
    for (const role of ['Admin', 'Manager', 'Member']) {
      const res = await request(app).post('/api/auth/demo/login').send({ role });
      expect(res.status).toBe(200);
      expect(res.body.data.token).toBeTruthy();
      expect(res.body.data.user.role).toBe(role);
      expect(res.body.data.user.isDemo).toBe(true);
    }

    const wrongPrefix = await request(app).post('/auth/demo/login').send({ role: 'Member' });
    expect(wrongPrefix.status).toBe(404);

    const googleStart = await request(app).get('/api/auth/google');
    expect([302, 503]).toContain(googleStart.status);
  });
});
