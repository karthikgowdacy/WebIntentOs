import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Counter } from '../models/Counter.js';
import { WorkflowRun } from '../models/WorkflowRun.js';
import { Approval } from '../models/Approval.js';
import { AuditLog } from '../models/AuditLog.js';
import { Product } from '../models/Product.js';
import { Payment } from '../models/Payment.js';

const daysFromNow = (days) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date;
};

export async function seedDatabase({ reset = true } = {}) {
  if (reset) {
    await Promise.all([
      User.deleteMany({}),
      Project.deleteMany({}),
      Task.deleteMany({}),
      Counter.deleteMany({}),
      WorkflowRun.deleteMany({}),
      Approval.deleteMany({}),
      AuditLog.deleteMany({}),
    ]);
  }

  const existingUsers = await User.countDocuments();

  await Product.updateOne(
    { sku: 'LAP-ULT-14', isDemo: false, workspaceId: null },
    { $setOnInsert: {
      name: 'UltraBook Pro 14', sku: 'LAP-ULT-14', category: 'Laptop', price: 89999,
      currency: 'INR', specifications: { display: '14-inch 2.8K OLED', processor: 'Intel Core Ultra 7', memory: '16GB', storage: '512GB SSD' },
      rating: 4.6, inStock: true, description: 'Lightweight performance laptop for professional workflows.', isDemo: false, workspaceId: null,
    } },
    { upsert: true }
  );
  await Product.updateOne(
    { sku: 'LAP-GAM-16', isDemo: false, workspaceId: null },
    { $setOnInsert: {
      name: 'Nova Gamer 16', sku: 'LAP-GAM-16', category: 'Laptop', price: 119999,
      currency: 'INR', specifications: { display: '16-inch QHD 165Hz', processor: 'AMD Ryzen 9', memory: '32GB', storage: '1TB SSD' },
      rating: 4.7, inStock: true, description: 'High-performance gaming and creative workstation.', isDemo: false, workspaceId: null,
    } },
    { upsert: true }
  );
  await Product.updateOne(
    { sku: 'LAP-TRV-13', isDemo: false, workspaceId: null },
    { $setOnInsert: {
      name: 'AirLite 13', sku: 'LAP-TRV-13', category: 'Laptop', price: 72999,
      currency: 'INR', specifications: { display: '13-inch QHD', processor: 'AMD Ryzen 7', memory: '16GB', storage: '512GB SSD' },
      rating: 4.4, inStock: true, description: 'Compact ultralight laptop optimized for travel.', isDemo: false, workspaceId: null,
    } },
    { upsert: true }
  );

  await Payment.updateOne(
    { transactionId: 'TXN-DEMO-FAILED-1001', isDemo: false, workspaceId: null },
    { $setOnInsert: {
      transactionId: 'TXN-DEMO-FAILED-1001', amount: 4599, currency: 'INR', status: 'failed',
      paymentMethod: 'Visa ending 4242', initiatedAt: daysFromNow(-2), completedAt: null,
      failureCode: 'INSUFFICIENT_FUNDS', failureMessage: 'Issuer declined the payment because of insufficient funds.',
      merchantReference: 'ORDER-1001', isDemo: false, workspaceId: null,
    } },
    { upsert: true }
  );
  if (!reset && existingUsers > 0) {
    return { skipped: true };
  }

  const passwordHash = await bcrypt.hash('WebIntent@2026', 10);

  // 10 Users across Admin, Manager, and Member roles
  const users = await User.insertMany([
    {
      name: 'Aarav Mehta',
      email: 'aarav.admin@webintentos.dev',
      passwordHash,
      role: 'Admin',
      jobTitle: 'VP of Platform Engineering',
      department: 'Executive & Security',
      status: 'active',
    },
    {
      name: 'Priya Nair',
      email: 'priya.manager@webintentos.dev',
      passwordHash,
      role: 'Manager',
      jobTitle: 'Engineering Manager',
      department: 'Core Platform',
      status: 'active',
    },
    {
      name: 'Vikram Kapoor',
      email: 'vikram.manager@webintentos.dev',
      passwordHash,
      role: 'Manager',
      jobTitle: 'Product Delivery Lead',
      department: 'AI & Automation',
      status: 'active',
    },
    {
      name: 'Rahul Sharma',
      email: 'rahul@webintentos.dev',
      passwordHash,
      role: 'Member',
      jobTitle: 'Senior Backend Engineer',
      department: 'Core Platform',
      status: 'active',
    },
    {
      name: 'Ananya Verma',
      email: 'ananya@webintentos.dev',
      passwordHash,
      role: 'Member',
      jobTitle: 'Frontend Systems Engineer',
      department: 'Design Systems',
      status: 'active',
    },
    {
      name: 'Rohan Kulkarni',
      email: 'rohan@webintentos.dev',
      passwordHash,
      role: 'Member',
      jobTitle: 'Cloud Infrastructure Engineer',
      department: 'DevOps',
      status: 'active',
    },
    {
      name: 'Sneha Iyer',
      email: 'sneha@webintentos.dev',
      passwordHash,
      role: 'Member',
      jobTitle: 'AI Integration Specialist',
      department: 'AI & Automation',
      status: 'active',
    },
    {
      name: 'Kabir Malhotra',
      email: 'kabir@webintentos.dev',
      passwordHash,
      role: 'Member',
      jobTitle: 'Security & QA Engineer',
      department: 'Security',
      status: 'active',
    },
    {
      name: 'Meera Joshi',
      email: 'meera@webintentos.dev',
      passwordHash,
      role: 'Member',
      jobTitle: 'Data Pipeline Engineer',
      department: 'Analytics',
      status: 'active',
    },
    {
      name: 'Devansh Patel',
      email: 'devansh@webintentos.dev',
      passwordHash,
      role: 'Member',
      jobTitle: 'Full-Stack Engineer',
      department: 'Core Platform',
      status: 'active',
    },
  ]);

  const [aarav, priya, vikram, rahul, ananya, rohan, sneha, kabir, meera, devansh] = users;

  // 5 Enterprise Projects (including Project Alpha)
  const projects = await Project.insertMany([
    {
      name: 'Project Alpha',
      description: 'Legacy customer portal migration and zero-downtime API gateway decommissioning.',
      ownerId: aarav._id,
      members: [aarav._id, priya._id, rahul._id, rohan._id, kabir._id],
      priority: 'high',
      status: 'active',
      startDate: daysFromNow(-60),
      deadline: daysFromNow(-4), // Delayed project
      progress: 62,
    },
    {
      name: 'Nova AI Gateway',
      description: 'Multi-provider LLM intent routing, schema validation, and token telemetry pipeline.',
      ownerId: vikram._id,
      members: [vikram._id, sneha._id, rahul._id, ananya._id, meera._id],
      priority: 'critical',
      status: 'active',
      startDate: daysFromNow(-45),
      deadline: daysFromNow(14),
      progress: 74,
    },
    {
      name: 'ZeroTrust RBAC Engine',
      description: 'Fine-grained policy enforcement, JWT rotation, and audit compliance middleware.',
      ownerId: priya._id,
      members: [priya._id, kabir._id, devansh._id, rohan._id],
      priority: 'high',
      status: 'active',
      startDate: daysFromNow(-30),
      deadline: daysFromNow(21),
      progress: 55,
    },
    {
      name: 'Pulse Analytics Suite',
      description: 'Real-time operational telemetry, workload balancing charts, and executive reporting.',
      ownerId: vikram._id,
      members: [vikram._id, meera._id, ananya._id, devansh._id],
      priority: 'medium',
      status: 'active',
      startDate: daysFromNow(-40),
      deadline: daysFromNow(30),
      progress: 68,
    },
    {
      name: 'Atlas Cloud Hardening',
      description: 'SOC2 Type II readiness, MongoDB Atlas encryption-at-rest, and automated failover drills.',
      ownerId: aarav._id,
      members: [aarav._id, rohan._id, kabir._id, rahul._id],
      priority: 'medium',
      status: 'completed',
      startDate: daysFromNow(-90),
      deadline: daysFromNow(-12),
      progress: 100,
    },
  ]);

  const [alpha, nova, zerotrust, pulse, atlas] = projects;

  // 36 Tasks (taskNumber 1..36), including Task 15 and Task 20 in active/overdue states
  const taskBlueprints = [
    // 1 - 7: Project Alpha
    { title: 'Decommission legacy OAuth1 endpoints', project: alpha, assignee: rahul, creator: aarav, priority: 'urgent', status: 'In Progress', due: -6, desc: 'Remove legacy token endpoints after traffic drops to 0%.' },
    { title: 'Verify reverse proxy rate-limit headers', project: alpha, assignee: rohan, creator: priya, priority: 'high', status: 'Todo', due: -3, desc: 'Ensure X-RateLimit headers align with gateway SLA.' },
    { title: 'Audit Alpha database index coverage', project: alpha, assignee: kabir, creator: aarav, priority: 'high', status: 'Blocked', due: -8, desc: 'Blocked waiting for production query slow-log export.' },
    { title: 'Migrate webhook retry queue to DLQ', project: alpha, assignee: devansh, creator: priya, priority: 'medium', status: 'Completed', due: -10, desc: 'Move dead-letter webhook events to persistent queue.' },
    { title: 'Run smoke tests on Alpha staging cluster', project: alpha, assignee: kabir, creator: priya, priority: 'medium', status: 'Completed', due: -5, desc: 'Validate regression suite across 40 endpoints.' },
    { title: 'Update DNS TTL prior to Alpha cutover', project: alpha, assignee: rohan, creator: aarav, priority: 'high', status: 'Todo', due: 2, desc: 'Lower TTL to 60s before final cutover window.' },
    { title: 'Archive deprecated SOAP adapter docs', project: alpha, assignee: ananya, creator: priya, priority: 'low', status: 'Completed', due: -14, desc: 'Mark deprecated documentation as read-only.' },

    // 8 - 16: Nova AI Gateway (Note: Task 15 is here!)
    { title: 'Implement Gemini structured JSON schema validator', project: nova, assignee: sneha, creator: vikram, priority: 'urgent', status: 'Completed', due: -7, desc: 'Validate every AI action plan against Zod schemas.' },
    { title: 'Add circuit breaker for LLM API timeouts', project: nova, assignee: rahul, creator: vikram, priority: 'urgent', status: 'In Progress', due: -2, desc: 'Prevent cascading latency when external AI APIs degrade.' },
    { title: 'Build workflow step retry telemetry', project: nova, assignee: meera, creator: vikram, priority: 'high', status: 'Todo', due: -5, desc: 'Emit step timing metrics to operational analytics.' },
    { title: 'Create command autocomplete suggestions', project: nova, assignee: ananya, creator: vikram, priority: 'medium', status: 'Completed', due: -3, desc: 'Add keyboard-accessible intent presets in Command Center.' },
    { title: 'Benchmark prompt latency across regions', project: nova, assignee: sneha, creator: vikram, priority: 'low', status: 'Completed', due: -1, desc: 'Measure p95 response latency across 3 deployment zones.' },
    { title: 'Add idempotency key check on workflow runs', project: nova, assignee: rahul, creator: vikram, priority: 'high', status: 'Completed', due: -4, desc: 'Guarantee write operations never execute twice.' },
    { title: 'Design interactive workflow timeline cards', project: nova, assignee: ananya, creator: vikram, priority: 'medium', status: 'In Progress', due: 4, desc: 'Render live step states with Socket.IO subscriptions.' },
    { title: 'Patch critical privilege escalation check in tool registry', project: nova, assignee: devansh, creator: vikram, priority: 'urgent', status: 'Todo', due: -5, desc: 'Task 15: Enforce strict server-side role verification before executing write tools.' },
    { title: 'Document AI safety boundaries for hackathon judges', project: nova, assignee: sneha, creator: vikram, priority: 'medium', status: 'Todo', due: 6, desc: 'Summarize tool-registry allowlist and prompt isolation.' },

    // 17 - 24: ZeroTrust RBAC Engine (Note: Task 20 is here!)
    { title: 'Enforce strict role checks on project deletion', project: zerotrust, assignee: kabir, creator: priya, priority: 'urgent', status: 'In Progress', due: -4, desc: 'Ensure only Admin owners can approve project deletions.' },
    { title: 'Implement approval snapshot staleness detector', project: zerotrust, assignee: devansh, creator: priya, priority: 'high', status: 'Completed', due: -2, desc: 'Reject stale approvals when target task was modified.' },
    { title: 'Configure Helmet CSP & security headers', project: zerotrust, assignee: rohan, creator: priya, priority: 'high', status: 'Completed', due: -8, desc: 'Harden Express HTTP response headers.' },
    { title: 'Rotate staging JWT signing keys and verify sessions', project: zerotrust, assignee: ananya, creator: priya, priority: 'high', status: 'Todo', due: -1, desc: 'Task 20: Coordinate key rotation across API gateway and worker nodes.' },
    { title: 'Write RBAC penetration test suite', project: zerotrust, assignee: kabir, creator: priya, priority: 'urgent', status: 'Todo', due: 3, desc: 'Test Member attempting Manager/Admin endpoints.' },
    { title: 'Add per-user API rate limiter store', project: zerotrust, assignee: rohan, creator: priya, priority: 'medium', status: 'In Progress', due: 5, desc: 'Protect intent planning endpoint from burst abuse.' },
    { title: 'Sanitize audit log metadata payloads', project: zerotrust, assignee: devansh, creator: priya, priority: 'medium', status: 'Completed', due: -6, desc: 'Strip sensitive tokens before writing AuditLog records.' },
    { title: 'Verify bcrypt cost factor compliance', project: zerotrust, assignee: kabir, creator: aarav, priority: 'low', status: 'Completed', due: -15, desc: 'Confirm password hashes meet minimum work factor.' },

    // 25 - 31: Pulse Analytics Suite
    { title: 'Build employee workload aggregation pipeline', project: pulse, assignee: meera, creator: vikram, priority: 'high', status: 'Completed', due: -5, desc: 'Aggregate active, overdue, and completed tasks per member.' },
    { title: 'Fix Recharts responsive container resize jitter', project: pulse, assignee: ananya, creator: vikram, priority: 'medium', status: 'In Progress', due: -2, desc: 'Stabilize chart layout transitions on sidebar collapse.' },
    { title: 'Implement CSV and Markdown report exporter', project: pulse, assignee: devansh, creator: vikram, priority: 'medium', status: 'Todo', due: 7, desc: 'Allow exporting AI-generated executive reports.' },
    { title: 'Add project delay variance calculation', project: pulse, assignee: meera, creator: vikram, priority: 'high', status: 'Blocked', due: -3, desc: 'Waiting on finalized baseline schedule timestamps.' },
    { title: 'Optimize dashboard MongoDB compound indexes', project: pulse, assignee: rahul, creator: priya, priority: 'high', status: 'Completed', due: -9, desc: 'Reduce /api/dashboard query latency under 30ms.' },
    { title: 'Create weekly executive KPI digest schema', project: pulse, assignee: meera, creator: vikram, priority: 'low', status: 'Todo', due: 10, desc: 'Standardize metrics block for generated reports.' },
    { title: 'Add date range filter to Analytics page', project: pulse, assignee: ananya, creator: vikram, priority: 'medium', status: 'Todo', due: 8, desc: 'Support 7d, 30d, and 90d analytical windows.' },

    // 32 - 36: Atlas Cloud Hardening
    { title: 'Enable TLS 1.3 enforcement on Atlas cluster', project: atlas, assignee: rohan, creator: aarav, priority: 'high', status: 'Completed', due: -20, desc: 'Enforce encrypted connections for all Mongoose clients.' },
    { title: 'Verify automated backup restore drill', project: atlas, assignee: kabir, creator: aarav, priority: 'high', status: 'Completed', due: -18, desc: 'Restore point-in-time snapshot into isolated sandbox.' },
    { title: 'Configure IP allowlist for Render egress', project: atlas, assignee: rohan, creator: aarav, priority: 'medium', status: 'Completed', due: -16, desc: 'Restrict Atlas network access to production backend IPs.' },
    { title: 'Audit Mongoose schema strict mode flags', project: atlas, assignee: rahul, creator: aarav, priority: 'medium', status: 'Completed', due: -15, desc: 'Ensure no unvalidated fields persist to MongoDB.' },
    { title: 'Sign off SOC2 infrastructure checklist', project: atlas, assignee: aarav, creator: aarav, priority: 'low', status: 'Completed', due: -12, desc: 'Final compliance sign-off for Q4 audit.' },
  ];

  await Counter.create({ _id: 'taskNumber', seq: taskBlueprints.length });

  const tasksToInsert = taskBlueprints.map((item, idx) => ({
    taskNumber: idx + 1,
    title: item.title,
    description: item.desc,
    projectId: item.project._id,
    assignedTo: item.assignee._id,
    createdBy: item.creator._id,
    priority: item.priority,
    status: item.status,
    dueDate: daysFromNow(item.due),
    completedAt: item.status === 'Completed' ? daysFromNow(item.due) : null,
  }));

  const tasks = await Task.insertMany(tasksToInsert);

  // Sample historical WorkflowRun & AuditLog entries so history & dashboard aren't blank
  const sampleWorkflow = await WorkflowRun.create({
    userId: priya._id,
    originalCommand: 'Analyze team workload across active projects',
    interpretedIntent: {
      intent: 'analyze_team_workload',
      entities: { scope: 'all' },
      requiresConfirmation: false,
    },
    interpretationSource: 'gemini',
    executionPlan: {
      summary: 'Aggregate task counts, overdue counts, and active load per team member',
      steps: [
        { tool: 'getTeamWorkload', arguments: { scope: 'all' }, isWriteOperation: false },
      ],
    },
    steps: [
      { stepIndex: 0, stage: 'Intent Received', name: 'Intent Received', description: 'Received natural language command', status: 'completed', startedAt: daysFromNow(-1), completedAt: daysFromNow(-1) },
      { stepIndex: 1, stage: 'Intent Understood', name: 'Intent Understood', description: 'Classified as analyze_team_workload', status: 'completed', startedAt: daysFromNow(-1), completedAt: daysFromNow(-1) },
      { stepIndex: 2, stage: 'Workflow Generated', name: 'Workflow Generated', description: 'Built 1-step analytical execution plan', status: 'completed', startedAt: daysFromNow(-1), completedAt: daysFromNow(-1) },
      { stepIndex: 3, stage: 'Permissions Validated', name: 'Permissions Validated', description: 'Verified Manager read scope', status: 'completed', startedAt: daysFromNow(-1), completedAt: daysFromNow(-1) },
      { stepIndex: 4, stage: 'Executing', name: 'Execute getTeamWorkload', description: 'Computed live MongoDB workload metrics', tool: 'getTeamWorkload', status: 'completed', startedAt: daysFromNow(-1), completedAt: daysFromNow(-1) },
      { stepIndex: 5, stage: 'Verifying', name: 'Verifying', description: 'Verified 10 user records aggregated', status: 'completed', startedAt: daysFromNow(-1), completedAt: daysFromNow(-1) },
      { stepIndex: 6, stage: 'Completed', name: 'Completed', description: 'Workflow completed successfully', status: 'completed', startedAt: daysFromNow(-1), completedAt: daysFromNow(-1) },
    ],
    currentStage: 'Completed',
    status: 'completed',
    requiresApproval: false,
    dynamicUiType: 'team_workload',
    finalResult: { summary: 'Workload analysis generated across 10 team members.' },
    executedOnce: true,
  });

  // Sample pending approval so Approval Center demonstrates real workflow governance immediately
  const task10 = tasks[9];
  const pendingWorkflow = await WorkflowRun.create({
    userId: priya._id,
    originalCommand: 'Assign task 10 to Rahul',
    interpretedIntent: {
      intent: 'assign_task',
      entities: { taskNumber: 10, employeeName: 'Rahul' },
      requiresConfirmation: true,
    },
    interpretationSource: 'gemini',
    executionPlan: {
      summary: 'Reassign Task #10 to Rahul Sharma after human approval',
      steps: [
        { tool: 'assignTask', arguments: { taskNumber: 10, assigneeName: 'Rahul' }, isWriteOperation: true },
      ],
    },
    steps: [
      { stepIndex: 0, stage: 'Intent Received', name: 'Intent Received', description: 'Received assignment command', status: 'completed', startedAt: new Date(), completedAt: new Date() },
      { stepIndex: 1, stage: 'Intent Understood', name: 'Intent Understood', description: 'Classified as assign_task', status: 'completed', startedAt: new Date(), completedAt: new Date() },
      { stepIndex: 2, stage: 'Workflow Generated', name: 'Workflow Generated', description: 'Prepared task assignment workflow', status: 'completed', startedAt: new Date(), completedAt: new Date() },
      { stepIndex: 3, stage: 'Permissions Validated', name: 'Permissions Validated', description: 'Manager role authorized to assign tasks', status: 'completed', startedAt: new Date(), completedAt: new Date() },
      { stepIndex: 4, stage: 'Awaiting Approval', name: 'Awaiting Approval', description: 'Human confirmation required before updating Task #10', tool: 'assignTask', isWriteOperation: true, status: 'awaiting_approval', startedAt: new Date() },
    ],
    currentStage: 'Awaiting Approval',
    status: 'awaiting_approval',
    requiresApproval: true,
    dynamicUiType: 'approval_required',
  });

  await Approval.create({
    workflowId: pendingWorkflow._id,
    requestedBy: priya._id,
    proposedAction: `Assign Task #10 (${task10.title}) to Rahul Sharma`,
    tool: 'assignTask',
    actionArguments: {
      taskId: task10._id.toString(),
      taskNumber: 10,
      assigneeId: rahul._id.toString(),
      assigneeName: rahul.name,
    },
    summary: {
      taskNumber: 10,
      taskTitle: task10.title,
      currentAssignee: meera.name,
      proposedAssignee: rahul.name,
      projectName: nova.name,
    },
    targetModel: 'Task',
    targetId: task10._id,
    targetSnapshot: {
      assignedTo: meera._id.toString(),
      status: task10.status,
      updatedAt: task10.updatedAt?.toISOString() || new Date().toISOString(),
    },
    reason: 'AI workflow proposed reassigning overdue task #10 to balance backend ownership.',
    permissionStatus: 'authorized',
    status: 'pending',
  });

  await AuditLog.insertMany([
    {
      userId: priya._id,
      workflowId: sampleWorkflow._id,
      originalCommand: 'Analyze team workload across active projects',
      detectedIntent: 'analyze_team_workload',
      action: 'getTeamWorkload',
      result: { membersAnalyzed: 10 },
      resultSummary: 'Analyzed workload distribution for 10 active team members.',
      status: 'success',
      timestamp: daysFromNow(-1),
    },
    {
      userId: priya._id,
      workflowId: pendingWorkflow._id,
      originalCommand: 'Assign task 10 to Rahul',
      detectedIntent: 'assign_task',
      action: 'assignTask',
      result: { approvalRequired: true, taskNumber: 10 },
      resultSummary: 'Queued approval request to assign Task #10 to Rahul Sharma.',
      status: 'pending_approval',
      timestamp: new Date(),
    },
  ]);

  return {
    users: users.length,
    projects: projects.length,
    tasks: tasks.length,
    workflows: 2,
    approvals: 1,
    auditLogs: 2,
  };
}
