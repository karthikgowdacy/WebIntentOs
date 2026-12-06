import { GoogleGenerativeAI } from '@google/generative-ai';
import { z } from 'zod';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Project } from '../models/Project.js';
import { AppError } from '../utils/errors.js';
import { TOOL_REGISTRY } from './toolRegistry.js';
import { getAccessibleProjectIds } from './rbacService.js';

const VALID_TOOL_NAMES = Object.keys(TOOL_REGISTRY);
const GEMINI_TIMEOUT_MS = env.geminiTimeoutMs;

function extractJsonText(rawText) {
  const trimmed = String(rawText || '').trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

const plannedActionSchema = z.object({
  tool: z.string(),
  arguments: z.record(z.any()).optional().default({}),
  description: z.string().optional().default(''),
});

const aiPlanSchema = z.object({
  intent: z.string().min(1),
  summary: z.string().optional().default(''),
  entities: z.record(z.any()).optional().default({}),
  actions: z.array(plannedActionSchema).optional().default([]),
  requiresConfirmation: z.boolean().optional().default(false),
  needsClarification: z.boolean().optional().default(false),
  clarificationQuestion: z.string().nullable().optional().default(null),
  unsupported: z.boolean().optional().default(false),
  unsupportedReason: z.string().nullable().optional().default(null),
});

function buildSystemPrompt({ projects, employees, user }) {
  return `You are the Intent Interpretation Engine for WebIntentOS ("Stop Navigating. Start Intending.").
Your job is to convert the authenticated user's natural language objective into a strict JSON execution plan using ONLY the registered tools below.

Current User Context:
- Name: ${user.name}
- Role: ${user.role}

Known Projects in Workspace: ${projects.map((p) => p.name).join(', ') || 'None'}
Known Employees in Workspace: ${employees.map((e) => e.name).join(', ') || 'None'}

OFFICIAL SCENARIO TOOLS:
- searchProducts: { query?: string, names?: string[], category?: string, limit?: number }
- getProductDetails: { name?: string, sku?: string }
- compareProducts: { productNames?: string[], skus?: string[] }
- getPaymentDetails: { transactionId?: string }
- investigatePaymentFailure: { transactionId?: string }
- getHistoricalData: { from?: string, to?: string, reportType?: "project" | "task" | "audit" | "general" }
- verifyReport: { reportType?: "project" | "task" | "audit" | "general", from?: string, to?: string }
- exportReport: { reportType?: "project" | "task" | "audit" | "general", format?: "markdown" | "csv" | "json", from?: string, to?: string }

REGISTERED TOOLS (ONLY THESE MAY BE USED):
1. getOverdueTasks: { scope?: "all" | "my_team" | "mine", includeUrgentUpcoming?: boolean }
2. getProjectDetails: { projectName?: string, status?: "all" | "planning" | "active" | "on_hold" | "completed" | "archived" | "delayed" }
3. getTeamWorkload: { scope?: "all" | "my_team" | "mine" }
4. getMyTasks: { pendingOnly?: boolean, status?: "all" | "Todo" | "In Progress" | "Completed" | "Blocked" }
5. createProject: { name: string, description?: string, priority?: "low" | "medium" | "high" | "critical", status?: "planning" | "active" | "on_hold" | "completed" | "archived", deadline?: string }
5. assignTask: { taskNumber?: number, taskTitle?: string, selectMostUrgentOverdue?: boolean, assigneeName: string }
6. updateTaskStatus: { taskNumber?: number, taskTitle?: string, status: "Todo" | "In Progress" | "Completed" | "Blocked" }
7. createTask: { title: string, description?: string, projectName: string, assigneeName?: string, priority?: "low" | "medium" | "high" | "urgent", dueDate?: string }
8. generateReport: { reportType?: "weekly_project" | "priority_overdue" | "team_workload" | "general", projectName?: string }
9. getProjectStatistics: { focus?: "overview" | "most_delayed" | "immediate_attention" }
10. searchEmployees: { query?: string, role?: "Admin" | "Manager" | "Member" }
11. deleteProject: { projectName: string }

STRICT RULES:
- Return valid JSON only matching this structure:
  {
    "intent": string,
    "summary": string,
    "entities": object,
    "actions": [{ "tool": string, "arguments": object, "description": string }],
    "requiresConfirmation": boolean,
    "needsClarification": boolean,
    "clarificationQuestion": string | null,
    "unsupported": boolean,
    "unsupportedReason": string | null
  }
- NEVER invent task numbers, project IDs, or fake database results.
- Note on employee names: If the user mentions an employee name (even one not in the list above, e.g. "Zara"), STILL pass that exact name to assignTask's assigneeName so the backend validation cleanly reports that the employee does not exist!
- If the command is ambiguous (e.g., "Assign this task to Rahul" or "Mark it done" without specifying which task number/title or "most urgent"), set "needsClarification": true, "clarificationQuestion": "helpful question", and "actions": [].
- If the command requests capabilities outside WebIntentOS (e.g., sending emails, booking flights, running raw database queries, deleting all users), set "unsupported": true, "unsupportedReason": "clear explanation", and "actions": [].
- Set "requiresConfirmation": true whenever any action is createProject, assignTask, updateTaskStatus, createTask, or deleteProject.
- For multi-step objectives like "Find all overdue tasks, identify the employees responsible, assign the most urgent task to Rahul, and generate a priority report":
  emit [getOverdueTasks, assignTask(selectMostUrgentOverdue: true, assigneeName: "Rahul"), generateReport(reportType: "priority_overdue")].`;
}

export function deterministicIntentFallback(command) {
  const text = command.trim().replace(/[.!?]+$/, '').trim();
  const lower = text.toLowerCase();

  // Ambiguous pronoun checks without task identifier
  if (
    (/\b(this task|that task|it)\b/i.test(lower)) &&
    !/task\s*#?\d+/i.test(lower) &&
    !/most urgent/i.test(lower) &&
    /\b(assign|mark|complete|update|delete)\b/i.test(lower)
  ) {
    return {
      intent: 'needs_clarification',
      summary: 'Command references an unspecified task.',
      entities: {},
      actions: [],
      requiresConfirmation: false,
      needsClarification: true,
      clarificationQuestion:
        'Please specify which task you mean (for example, "Task #15" or the task title) before I can prepare an execution plan.',
      unsupported: false,
      unsupportedReason: null,
    };
  }

  // Unsupported capabilities check
  if (/\b(email|slack|flight|weather|sql|drop table|shell|bash)\b/i.test(lower)) {
    return {
      intent: 'unsupported_capability',
      summary: 'Requested action is outside supported WebIntentOS capabilities.',
      entities: {},
      actions: [],
      requiresConfirmation: false,
      needsClarification: false,
      clarificationQuestion: null,
      unsupported: true,
      unsupportedReason:
        'WebIntentOS only executes registered workspace operations (projects, tasks, workload analytics, reports, and approvals). External integrations or raw system commands are not permitted.',
    };
  }

  // Product comparison
  if (/(compare|comparison|compare these|compare these three)/i.test(lower) && /(product|products|items|laptops)/i.test(lower)) {
    const quotedNames = [...text.matchAll(/["']([^"']+)["']/g)].map((m) => m[1].trim()).filter(Boolean);
    const names = quotedNames.length >= 2 ? quotedNames.slice(0, 3) : [];
    return names.length >= 2
      ? {
          intent: 'compare_products', summary: `Compare verified products: ${names.join(', ')}`,
          entities: { productNames: names },
          actions: [{ tool: 'compareProducts', arguments: { productNames: names }, description: `Compare ${names.join(', ')} using verified MongoDB records` }],
          requiresConfirmation: false, needsClarification: false, clarificationQuestion: null, unsupported: false, unsupportedReason: null,
        }
      : {
          intent: 'needs_clarification', summary: 'Product identifiers were not unambiguous.', entities: {}, actions: [],
          requiresConfirmation: false, needsClarification: true,
          clarificationQuestion: 'Which product names or SKUs should I compare?', unsupported: false, unsupportedReason: null,
        };
  }

  // Payment investigation
  const transactionMatch = text.match(/(?:transaction|payment)\s*(?:id\s*)?[#:]?\s*([A-Z0-9][A-Z0-9-]{5,159})/i);
  if (/payment failed|why.*payment|investigate.*payment|find.*payment/i.test(lower) && !transactionMatch) {
    return {
      intent: 'needs_clarification', summary: 'Payment transaction ID is required.', entities: {}, actions: [],
      requiresConfirmation: false, needsClarification: true,
      clarificationQuestion: 'Please provide the transaction ID for the failed payment.', unsupported: false, unsupportedReason: null,
    };
  }
  if (transactionMatch) {
    const transactionId = transactionMatch[1].toUpperCase();
    return {
      intent: 'investigate_payment_failure', summary: `Investigate payment ${transactionId}`,
      entities: { transactionId },
      actions: [{ tool: 'investigatePaymentFailure', arguments: { transactionId }, description: `Retrieve and interpret verified payment failure details for ${transactionId}` }],
      requiresConfirmation: false, needsClarification: false, clarificationQuestion: null, unsupported: false, unsupportedReason: null,
    };
  }

  // Historical report preparation
  if (/prepare|generate|create|weekly|last month|historical|report/i.test(lower) && /report|last month|historical/i.test(lower)) {
    let reportType = 'general';
    if (/project/.test(lower)) reportType = 'project';
    else if (/task/.test(lower)) reportType = 'task';
    else if (/audit/.test(lower)) reportType = 'audit';
    return {
      intent: 'prepare_historical_report', summary: 'Prepare a verified report from actual historical records.',
      entities: { reportType, dateRange: 'last month' },
      actions: [{ tool: 'verifyReport', arguments: { reportType }, description: 'Retrieve and verify historical source records' }, { tool: 'exportReport', arguments: { reportType, format: 'markdown' }, description: 'Prepare a Markdown export for the verified report' }],
      requiresConfirmation: false, needsClarification: false, clarificationQuestion: null, unsupported: false, unsupportedReason: null,
    };
  }

  // Multi-step: overdue + assign most urgent + report
  if (lower.includes('overdue') && lower.includes('assign') && lower.includes('report')) {
    const assigneeMatch = text.match(/to\s+([a-zA-Z]+(?:\s+[a-zA-Z]+)?)(?:\s*,|\s+and|\s*$)/i);
    const assigneeName = assigneeMatch ? assigneeMatch[1].trim() : '';
    return {
      intent: 'overdue_triage_assign_and_report',
      summary: 'Find overdue tasks, assign most urgent task, and generate priority report.',
      entities: { assigneeName },
      actions: [
        { tool: 'getOverdueTasks', arguments: { scope: 'all' }, description: 'Retrieve all overdue tasks and responsible employees' },
        {
          tool: 'assignTask',
          arguments: { selectMostUrgentOverdue: true, assigneeName },
          description: `Assign the most urgent overdue task to ${assigneeName || 'target employee'}`,
        },
        { tool: 'generateReport', arguments: { reportType: 'priority_overdue' }, description: 'Generate overdue priority report' },
      ],
      requiresConfirmation: true,
      needsClarification: !assigneeName,
      clarificationQuestion: !assigneeName ? 'Who should the most urgent task be assigned to?' : null,
      unsupported: false,
      unsupportedReason: null,
    };
  }

  // Create project
  const createProjectMatch = text.match(/create\s+(?:a\s+)?(?:new\s+)?project\s+(?:named\s+)?["']?(.+?)["']?$/i);
  if (lower.includes('create') && lower.includes('project') && createProjectMatch) {
    const projectName = createProjectMatch[1].replace(/[.!?]+$/, '').trim();
    if (projectName && projectName !== 'project') {
      return {
        intent: 'create_project',
        summary: `Create project ${projectName}`,
        entities: { projectName },
        actions: [{ tool: 'createProject', arguments: { name: projectName }, description: `Create project "${projectName}"` }],
        requiresConfirmation: true,
        needsClarification: false,
        clarificationQuestion: null,
        unsupported: false,
        unsupportedReason: null,
      };
    }
  }

  // Create task
  const createTaskMatch = text.match(/create\s+(?:a\s+)?task\s+(?:for\s+)?(.+?)\s+(?:for|in)\s+(?:the\s+)?project\s+(.+)$/i);
  if (lower.includes('create') && lower.includes('task') && createTaskMatch) {
    const taskTitle = createTaskMatch[1].replace(/[.!?]+$/, '').trim();
    const projectName = createTaskMatch[2].replace(/[.!?]+$/, '').trim();
    return {
      intent: 'create_task',
      summary: `Create task ${taskTitle} in ${projectName}`,
      entities: { taskTitle, projectName },
      actions: [{ tool: 'createTask', arguments: { title: taskTitle, projectName }, description: `Create task "${taskTitle}" in "${projectName}"` }],
      requiresConfirmation: true,
      needsClarification: false,
      clarificationQuestion: null,
      unsupported: false,
      unsupportedReason: null,
    };
  }

  // Delete project
  const deleteProjectMatch = text.match(/delete\s+(?:the\s+)?(?:project\s+)?([a-zA-Z0-9 _-]+)$/i);
  if (lower.includes('delete') && lower.includes('project') && deleteProjectMatch) {
    const projectName = deleteProjectMatch[1].trim();
    return {
      intent: 'delete_project',
      summary: `Delete project ${projectName}`,
      entities: { projectName },
      actions: [
        { tool: 'deleteProject', arguments: { projectName }, description: `Delete project "${projectName}" after verification` },
      ],
      requiresConfirmation: true,
      needsClarification: false,
      clarificationQuestion: null,
      unsupported: false,
      unsupportedReason: null,
    };
  }

  // Assign task N to Employee
  const assignMatch = text.match(/assign\s+(?:task\s*#?(\d+)|"([^"]+)")\s+to\s+(.+)/i);
  if (assignMatch) {
    const taskNumber = assignMatch[1] ? Number(assignMatch[1]) : undefined;
    const taskTitle = assignMatch[2] ? assignMatch[2].trim() : undefined;
    const assigneeName = assignMatch[3].replace(/[.!?]+$/, '').trim();
    return {
      intent: 'assign_task',
      summary: `Assign ${taskNumber ? `Task #${taskNumber}` : taskTitle} to ${assigneeName}`,
      entities: { taskNumber, taskTitle, assigneeName },
      actions: [
        {
          tool: 'assignTask',
          arguments: { ...(taskNumber ? { taskNumber } : { taskTitle }), assigneeName },
          description: `Assign task to ${assigneeName}`,
        },
      ],
      requiresConfirmation: true,
      needsClarification: false,
      clarificationQuestion: null,
      unsupported: false,
      unsupportedReason: null,
    };
  }

  // Update task status (Mark task N as completed / in progress / blocked / todo)
  const statusMatch = text.match(/(?:mark|set|update)\s+task\s*#?(\d+)\s+(?:as|to)\s+(completed|done|in progress|blocked|todo)/i);
  if (statusMatch) {
    const taskNumber = Number(statusMatch[1]);
    const rawStatus = statusMatch[2].toLowerCase();
    const statusMap = {
      completed: 'Completed',
      done: 'Completed',
      'in progress': 'In Progress',
      blocked: 'Blocked',
      todo: 'Todo',
    };
    const status = statusMap[rawStatus] || 'Completed';
    return {
      intent: 'update_task_status',
      summary: `Update Task #${taskNumber} status to ${status}`,
      entities: { taskNumber, status },
      actions: [
        {
          tool: 'updateTaskStatus',
          arguments: { taskNumber, status },
          description: `Set Task #${taskNumber} status to ${status}`,
        },
      ],
      requiresConfirmation: true,
      needsClarification: false,
      clarificationQuestion: null,
      unsupported: false,
      unsupportedReason: null,
    };
  }

  // Overdue tasks + optional report
  if (lower.includes('overdue')) {
    const actions = [
      {
        tool: 'getOverdueTasks',
        arguments: { scope: lower.includes('my team') ? 'my_team' : lower.includes('my ') ? 'mine' : 'all' },
        description: 'Retrieve overdue tasks and responsible employees',
      },
    ];
    if (lower.includes('report')) {
      actions.push({
        tool: 'generateReport',
        arguments: { reportType: 'priority_overdue' },
        description: 'Generate overdue priority report',
      });
    }
    return {
      intent: 'find_overdue_tasks',
      summary: 'Retrieve overdue tasks from MongoDB',
      entities: { scope: actions[0].arguments.scope },
      actions,
      requiresConfirmation: false,
      needsClarification: false,
      clarificationQuestion: null,
      unsupported: false,
      unsupportedReason: null,
    };
  }

  // Team workload
  if (lower.includes('workload') || lower.includes('team capacity') || lower.includes('employee distribution')) {
    return {
      intent: 'analyze_team_workload',
      summary: 'Analyze active and overdue workload across team members',
      entities: { scope: 'all' },
      actions: [{ tool: 'getTeamWorkload', arguments: { scope: 'all' }, description: 'Analyze team workload' }],
      requiresConfirmation: false,
      needsClarification: false,
      clarificationQuestion: null,
      unsupported: false,
      unsupportedReason: null,
    };
  }

  // Generate report
  if (lower.includes('report') || lower.includes('summary')) {
    return {
      intent: 'generate_report',
      summary: 'Generate project status and KPI report from MongoDB',
      entities: { reportType: 'weekly_project' },
      actions: [
        { tool: 'generateReport', arguments: { reportType: 'weekly_project' }, description: 'Generate weekly project report' },
      ],
      requiresConfirmation: false,
      needsClarification: false,
      clarificationQuestion: null,
      unsupported: false,
      unsupportedReason: null,
    };
  }

  // My tasks
  if (lower.includes('my ') && lower.includes('task')) {
    const pendingOnly = lower.includes('pending') || lower.includes('open') || lower.includes('incomplete');
    return {
      intent: 'get_my_tasks',
      summary: pendingOnly ? 'Retrieve your pending tasks' : 'Retrieve your assigned tasks',
      entities: { pendingOnly },
      actions: [{ tool: 'getMyTasks', arguments: { pendingOnly }, description: 'Fetch user tasks' }],
      requiresConfirmation: false,
      needsClarification: false,
      clarificationQuestion: null,
      unsupported: false,
      unsupportedReason: null,
    };
  }

  // Most delayed project
  if (lower.includes('delayed') && lower.includes('project')) {
    return {
      intent: 'identify_delayed_project',
      summary: 'Identify projects past deadline or with highest overdue tasks',
      entities: { status: 'delayed' },
      actions: [
        { tool: 'getProjectDetails', arguments: { status: 'delayed' }, description: 'Analyze project delays' },
      ],
      requiresConfirmation: false,
      needsClarification: false,
      clarificationQuestion: null,
      unsupported: false,
      unsupportedReason: null,
    };
  }

  // Completed projects
  if (lower.includes('completed') && lower.includes('project')) {
    return {
      intent: 'show_completed_projects',
      summary: 'List all completed projects',
      entities: { status: 'completed' },
      actions: [
        { tool: 'getProjectDetails', arguments: { status: 'completed' }, description: 'Fetch completed projects' },
      ],
      requiresConfirmation: false,
      needsClarification: false,
      clarificationQuestion: null,
      unsupported: false,
      unsupportedReason: null,
    };
  }

  // Tasks needing immediate attention
  if (lower.includes('immediate attention') || lower.includes('urgent task') || lower.includes('critical task')) {
    return {
      intent: 'find_urgent_tasks',
      summary: 'Identify overdue, urgent, and blocked tasks needing immediate attention',
      entities: { includeUrgentUpcoming: true },
      actions: [
        {
          tool: 'getOverdueTasks',
          arguments: { scope: 'all', includeUrgentUpcoming: true },
          description: 'Fetch urgent, overdue, and blocked tasks',
        },
      ],
      requiresConfirmation: false,
      needsClarification: false,
      clarificationQuestion: null,
      unsupported: false,
      unsupportedReason: null,
    };
  }

  // Employees search
  if (lower.includes('employee') || lower.includes('team member') || lower.includes('who works')) {
    return {
      intent: 'search_employees',
      summary: 'Search active workspace employees',
      entities: {},
      actions: [{ tool: 'searchEmployees', arguments: { query: '' }, description: 'List active employees' }],
      requiresConfirmation: false,
      needsClarification: false,
      clarificationQuestion: null,
      unsupported: false,
      unsupportedReason: null,
    };
  }

  return {
    intent: 'needs_clarification',
    summary: 'Command intent could not be mapped unambiguously.',
    entities: {},
    actions: [],
    requiresConfirmation: false,
    needsClarification: true,
    clarificationQuestion:
      'I could not determine the exact operation from that request. Try specifying whether you want to inspect overdue tasks, analyze team workload, generate a report, assign a task (e.g., "Assign task 15 to Rahul"), or update a task status.',
    unsupported: false,
    unsupportedReason: null,
  };
}

export async function interpretUserIntent({ command, user, allowFallback = false, geminiClientOverride = null }) {
  const accessibleProjectIds = await getAccessibleProjectIds(user);
  const projectFilter = accessibleProjectIds !== null ? { _id: { $in: accessibleProjectIds } } : {};

  const [projects, employees] = await Promise.all([
    Project.find(projectFilter).select('name status').limit(25),
    User.find({ status: 'active' }).select('name role').limit(30),
  ]);

  const useFallbackIfUnavailable = allowFallback || env.allowDeterministicFallback;

  if (!env.geminiApiKey && !geminiClientOverride) {
    if (useFallbackIfUnavailable) {
      return {
        plan: deterministicIntentFallback(command),
        interpretationSource: 'rule_fallback',
        fallbackReason: 'GEMINI_API_KEY is not configured on the server.',
      };
    }
    throw new AppError(
      'Gemini AI service is not configured (GEMINI_API_KEY missing). Configure GEMINI_API_KEY or retry with rule-based fallback mode.',
      503,
      'GEMINI_UNAVAILABLE',
      { canUseFallback: true }
    );
  }

  let timeoutId = null;
  try {
    const genAI = geminiClientOverride || new GoogleGenerativeAI(env.geminiApiKey);
    const model = genAI.getGenerativeModel({
      model: env.geminiModel,
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.1,
      },
      systemInstruction: buildSystemPrompt({ projects, employees, user }),
    });

    const timeoutPromise = new Promise((_, reject) => {
      timeoutId = setTimeout(
        () => reject(new Error(`Gemini API request timed out after ${GEMINI_TIMEOUT_MS}ms`)),
        GEMINI_TIMEOUT_MS
      );
    });

    const result = await Promise.race([
      model.generateContent(`User command: "${command}"`),
      timeoutPromise,
    ]);
    const rawText = extractJsonText(result.response.text());
    const parsedJson = JSON.parse(rawText);
    const validated = aiPlanSchema.parse(parsedJson);

    // Enforce tool allowlist strictly
    for (const action of validated.actions) {
      if (!VALID_TOOL_NAMES.includes(action.tool)) {
        throw new AppError(
          `AI proposed an unregistered tool "${action.tool}", which was blocked by security policy.`,
          400,
          'UNREGISTERED_TOOL'
        );
      }
    }

    // Recompute requiresConfirmation independently from tool definitions (never trust AI alone)
    const hasWriteTool = validated.actions.some((a) => TOOL_REGISTRY[a.tool]?.isWriteOperation);
    validated.requiresConfirmation = hasWriteTool;

    return {
      plan: validated,
      interpretationSource: 'gemini',
      fallbackReason: null,
    };
  } catch (err) {
    if (err instanceof AppError) throw err;

    if (useFallbackIfUnavailable) {
      return {
        plan: deterministicIntentFallback(command),
        interpretationSource: 'rule_fallback',
        fallbackReason: `Gemini API unavailable: ${err.message}`,
      };
    }

    throw new AppError(
      `Gemini AI service is currently unavailable (${err.message}). You can retry or enable deterministic fallback mode.`,
      503,
      'GEMINI_UNAVAILABLE',
      { canUseFallback: true, providerError: err.message }
    );
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}
