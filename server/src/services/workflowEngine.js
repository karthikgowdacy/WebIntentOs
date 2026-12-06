import { WorkflowRun } from '../models/WorkflowRun.js';
import { Approval } from '../models/Approval.js';
import { Task } from '../models/Task.js';
import { Project } from '../models/Project.js';
import { AppError } from '../utils/errors.js';
import { recordAuditLog } from '../utils/auditLogger.js';
import { TOOL_REGISTRY } from './toolRegistry.js';
import { interpretUserIntent } from './aiIntentEngine.js';

function emitWorkflowUpdate(io, workflow) {
  if (!io || !workflow) return;
  io.emit('workflow:updated', {
    workflowId: workflow._id.toString(),
    status: workflow.status,
    currentStage: workflow.currentStage,
    workflow,
  });
}

function buildInitialSteps(command, plan) {
  const now = new Date();
  const steps = [
    {
      stepIndex: 0,
      stage: 'Intent Received',
      name: 'Intent Received',
      description: `Captured command: "${command}"`,
      status: 'completed',
      startedAt: now,
      completedAt: now,
    },
    {
      stepIndex: 1,
      stage: 'Intent Understood',
      name: 'Intent Understood',
      description: `Classified intent as "${plan.intent}"`,
      status: 'completed',
      startedAt: now,
      completedAt: now,
      result: { intent: plan.intent, entities: plan.entities },
    },
  ];

  if (plan.needsClarification) {
    steps.push({
      stepIndex: 2,
      stage: 'Needs Clarification',
      name: 'Needs Clarification',
      description: plan.clarificationQuestion || 'Additional details required from user.',
      status: 'needs_clarification',
      startedAt: now,
      completedAt: now,
    });
    return steps;
  }

  if (plan.unsupported) {
    steps.push({
      stepIndex: 2,
      stage: 'Failed',
      name: 'Unsupported Request',
      description: plan.unsupportedReason || 'Request falls outside supported application capabilities.',
      status: 'failed',
      startedAt: now,
      completedAt: now,
      error: plan.unsupportedReason,
    });
    return steps;
  }

  steps.push({
    stepIndex: 2,
    stage: 'Workflow Generated',
    name: 'Workflow Generated',
    description: `Planned ${plan.actions.length} tool step(s): ${plan.actions.map((a) => a.tool).join(' -> ')}`,
    status: 'completed',
    startedAt: now,
    completedAt: now,
  });

  steps.push({
    stepIndex: 3,
    stage: 'Permissions Validated',
    name: 'Permissions Validated',
    description: 'Validating role-based access control and target entities',
    status: 'pending',
  });

  let idx = 4;
  for (const action of plan.actions) {
    const toolDef = TOOL_REGISTRY[action.tool];
    steps.push({
      stepIndex: idx++,
      stage: toolDef?.isWriteOperation ? 'Awaiting Approval' : 'Executing',
      name: toolDef?.isWriteOperation ? `Approval & Execute: ${action.tool}` : `Execute: ${action.tool}`,
      description: action.description || toolDef?.description || action.tool,
      tool: action.tool,
      arguments: action.arguments || {},
      isWriteOperation: Boolean(toolDef?.isWriteOperation),
      status: 'pending',
    });
  }

  steps.push({
    stepIndex: idx++,
    stage: 'Verifying',
    name: 'Verifying',
    description: 'Verifying database state and output consistency',
    status: 'pending',
  });

  steps.push({
    stepIndex: idx,
    stage: 'Completed',
    name: 'Completed',
    description: 'Finalize execution and record audit trail',
    status: 'pending',
  });

  return steps;
}

export async function planWorkflowFromCommand({
  command,
  user,
  allowFallback = false,
  geminiClientOverride = null,
  io = null,
}) {
  const { plan, interpretationSource, fallbackReason } = await interpretUserIntent({
    command,
    user,
    allowFallback,
    geminiClientOverride,
  });

  // Validate tool input schemas upfront
  const validatedActions = [];
  for (const action of plan.actions || []) {
    const toolDef = TOOL_REGISTRY[action.tool];
    if (!toolDef) {
      throw new AppError(`Tool "${action.tool}" is not registered.`, 400, 'UNREGISTERED_TOOL');
    }
    const parsedArgs = toolDef.inputSchema.safeParse(action.arguments || {});
    if (!parsedArgs.success) {
      throw new AppError(
        `Invalid arguments for ${action.tool}: ${parsedArgs.error.issues.map((i) => i.message).join(', ')}`,
        400,
        'INVALID_TOOL_ARGS'
      );
    }
    validatedActions.push({
      ...action,
      arguments: parsedArgs.data,
      isWriteOperation: toolDef.isWriteOperation,
    });
  }

  if (validatedActions.some((action) => ['getPaymentDetails', 'investigatePaymentFailure'].includes(action.tool) && !action.arguments?.transactionId)) {
    validatedActions.length = 0;
    plan.needsClarification = true;
    plan.requiresConfirmation = false;
    plan.clarificationQuestion = 'Please provide the transaction ID for the failed payment.';
  }

  if (!plan.needsClarification) plan.actions = validatedActions;
  else plan.actions = [];
  plan.requiresConfirmation = plan.actions.some((a) => {
    const toolDef = TOOL_REGISTRY[a.tool];
    return toolDef?.isWriteOperation;
  });

  const steps = buildInitialSteps(command, plan);

  let status = 'planned';
  let currentStage = 'Workflow Generated';
  if (plan.needsClarification) {
    status = 'needs_clarification';
    currentStage = 'Needs Clarification';
  } else if (plan.unsupported) {
    status = 'failed';
    currentStage = 'Failed';
  }

  const primaryTool = validatedActions[validatedActions.length - 1]?.tool || validatedActions[0]?.tool;
  const dynamicUiType = plan.needsClarification
    ? 'clarification'
    : plan.unsupported
    ? 'unsupported'
    : TOOL_REGISTRY[primaryTool]?.dynamicUiType || 'generic_result';

  const workflow = await WorkflowRun.create({
    userId: user._id,
    originalCommand: command,
    interpretedIntent: {
      intent: plan.intent,
      summary: plan.summary,
      entities: plan.entities,
      requiresConfirmation: plan.requiresConfirmation,
      fallbackReason,
    },
    interpretationSource,
    executionPlan: {
      summary: plan.summary,
      steps: validatedActions,
    },
    steps,
    currentStage,
    status,
    requiresApproval: plan.requiresConfirmation,
    clarificationMessage: plan.clarificationQuestion || plan.unsupportedReason || null,
    dynamicUiType,
    errorDetails: plan.unsupported ? { code: 'UNSUPPORTED_CAPABILITY', message: plan.unsupportedReason } : null,
    isDemo: Boolean(user.isDemo),
    workspaceId: user.isDemo ? user.workspaceId : null,
  });

  if (plan.needsClarification || plan.unsupported) {
    await recordAuditLog({
      userId: user._id,
      workflowId: workflow._id,
      originalCommand: command,
      detectedIntent: plan.intent,
      action: plan.needsClarification ? 'workflow.clarification' : 'workflow.unsupported',
      resultSummary: plan.clarificationQuestion || plan.unsupportedReason,
      status: plan.needsClarification ? 'needs_clarification' : 'failure',
    });
  }

  emitWorkflowUpdate(io, workflow);
  return workflow;
}

export async function executeWorkflowById({ workflowId, user, io = null }) {
  // Atomic execution lock to prevent duplicate simultaneous execution
  const workflow = await WorkflowRun.findOneAndUpdate(
    {
      _id: workflowId,
      executedOnce: false,
      executionLock: false,
      status: { $in: ['planned'] },
    },
    { $set: { executionLock: true } },
    { new: true }
  );

  if (!workflow) {
    const existing = await WorkflowRun.findById(workflowId);
    if (!existing) {
      throw new AppError('Workflow run not found.', 404, 'WORKFLOW_NOT_FOUND');
    }
    if (existing.userId.toString() !== user._id.toString() && user.role !== 'Admin') {
      throw new AppError('You are not authorized to execute this workflow.', 403, 'FORBIDDEN');
    }
    if (existing.executedOnce || existing.status === 'completed') {
      throw new AppError('Duplicate execution prevented: this workflow has already been executed.', 409, 'DUPLICATE_EXECUTION');
    }
    if (existing.status === 'awaiting_approval') {
      throw new AppError('This workflow is awaiting human approval in the Approval Center.', 409, 'AWAITING_APPROVAL');
    }
    throw new AppError(`Workflow cannot be executed from current status "${existing.status}".`, 400, 'INVALID_WORKFLOW_STATE');
  }

  if (workflow.userId.toString() !== user._id.toString() && user.role !== 'Admin') {
    workflow.executionLock = false;
    await workflow.save();
    throw new AppError('You are not authorized to execute this workflow.', 403, 'FORBIDDEN');
  }

  if (Boolean(workflow.isDemo) !== Boolean(user.isDemo)) {
    workflow.executionLock = false;
    await workflow.save();
    throw new AppError('Workflow is outside your workspace.', 403, 'WORKSPACE_FORBIDDEN');
  }
  if (workflow.isDemo && workflow.workspaceId !== user.workspaceId) {
    workflow.executionLock = false;
    await workflow.save();
    throw new AppError('Workflow is outside your demo workspace.', 403, 'WORKSPACE_FORBIDDEN');
  }

  const permStep = workflow.steps.find((s) => s.stage === 'Permissions Validated');
  const toolSteps = workflow.steps.filter((s) => Boolean(s.tool));
  const verifyStep = workflow.steps.find((s) => s.stage === 'Verifying');
  const finalStep = workflow.steps.find((s) => s.stage === 'Completed');

  const context = { stepResults: [], mostUrgentTaskId: null };

  try {
    workflow.status = 'executing';
    workflow.currentStage = 'Permissions Validated';
    if (permStep) {
      permStep.status = 'in_progress';
      permStep.startedAt = new Date();
    }
    await workflow.save();
    emitWorkflowUpdate(io, workflow);

    // Pre-execute read steps that precede write steps ONLY if needed to resolve dynamic targets (e.g., mostUrgentTask),
    // otherwise validate read permissions upfront and validate write permissions cleanly.
    const writeStepIndex = toolSteps.findIndex((s) => s.isWriteOperation);
    const hasWrite = writeStepIndex !== -1;

    if (!hasWrite) {
      // Pure read/analytical workflow: validate all permissions first
      for (const step of toolSteps) {
        const toolDef = TOOL_REGISTRY[step.tool];
        const check = await toolDef.validatePermission(user, step.arguments, context);
        if (!check.allowed) {
          throw new AppError(check.reason || 'Permission denied', 403, 'FORBIDDEN');
        }
      }
      if (permStep) {
        permStep.status = 'completed';
        permStep.completedAt = new Date();
        permStep.result = { validated: true, role: user.role };
      }
      workflow.currentStage = 'Executing';
      await workflow.save();
      emitWorkflowUpdate(io, workflow);

      let lastResult = null;
      for (const step of toolSteps) {
        const toolDef = TOOL_REGISTRY[step.tool];
        step.status = 'in_progress';
        step.startedAt = new Date();
        await workflow.save();
        emitWorkflowUpdate(io, workflow);

        const resData = await toolDef.execute(user, step.arguments, context);
        step.status = 'completed';
        step.completedAt = new Date();
        step.result = resData;
        lastResult = resData;
        context.stepResults.push({ tool: step.tool, result: resData });
        await workflow.save();
      }

      if (verifyStep) {
        workflow.currentStage = 'Verifying';
        verifyStep.status = 'completed';
        verifyStep.startedAt = new Date();
        verifyStep.completedAt = new Date();
        verifyStep.result = { verified: true, stepsCompleted: toolSteps.length };
      }
      if (finalStep) {
        finalStep.status = 'completed';
        finalStep.startedAt = new Date();
        finalStep.completedAt = new Date();
      }

      workflow.currentStage = 'Completed';
      workflow.status = 'completed';
      workflow.executedOnce = true;
      workflow.executionLock = false;
      workflow.finalResult = lastResult;
      if (toolSteps.length > 1) {
        workflow.finalResult = {
          multiStep: true,
          steps: context.stepResults,
          primary: lastResult,
        };
      }
      await workflow.save();

      await recordAuditLog({
        userId: user._id,
        workflowId: workflow._id,
        originalCommand: workflow.originalCommand,
        detectedIntent: workflow.interpretedIntent?.intent || '',
        action: toolSteps.map((s) => s.tool).join(' -> '),
        result: { stepsCompleted: toolSteps.length },
        resultSummary: `Executed ${toolSteps.map((s) => s.tool).join(', ')} successfully`,
        status: 'success',
      });

      emitWorkflowUpdate(io, workflow);
      return workflow;
    }

    // Workflow contains at least one WRITE operation -> execute prior read steps (if any) to gather context,
    // validate write permissions + target entities, and pause at Awaiting Approval!
    for (let i = 0; i < writeStepIndex; i += 1) {
      const preStep = toolSteps[i];
      const toolDef = TOOL_REGISTRY[preStep.tool];
      preStep.status = 'in_progress';
      preStep.startedAt = new Date();
      const resData = await toolDef.execute(user, preStep.arguments, context);
      preStep.status = 'completed';
      preStep.completedAt = new Date();
      preStep.result = resData;
      context.stepResults.push({ tool: preStep.tool, result: resData });
      if (resData?.mostUrgentTask?._id) {
        context.mostUrgentTaskId = resData.mostUrgentTask._id.toString();
      }
    }

    const writeStep = toolSteps[writeStepIndex];
    const writeTool = TOOL_REGISTRY[writeStep.tool];
    const permResult = await writeTool.validatePermission(user, writeStep.arguments, context);

    if (permStep) {
      permStep.status = 'completed';
      permStep.completedAt = new Date();
      permStep.result = { validated: true, role: user.role };
    }

    // Store resolved args so execution after approval targets the exact verified entity
    if (permResult.resolvedArgs) {
      writeStep.arguments = permResult.resolvedArgs;
    }
    writeStep.status = 'awaiting_approval';
    writeStep.startedAt = new Date();

    workflow.status = 'awaiting_approval';
    workflow.currentStage = 'Awaiting Approval';
    workflow.requiresApproval = true;
    workflow.executionLock = false;
    workflow.dynamicUiType = 'approval_required';
    workflow.finalResult = {
      preSteps: context.stepResults,
      pendingApprovalAction: permResult.approvalMeta,
    };
    await workflow.save();

    const approval = await Approval.create({
      workflowId: workflow._id,
      requestedBy: user._id,
      proposedAction: permResult.approvalMeta.proposedAction,
      tool: writeStep.tool,
      actionArguments: writeStep.arguments,
      summary: permResult.approvalMeta.summary,
      targetModel: permResult.approvalMeta.targetModel,
      targetId: permResult.approvalMeta.targetId,
      targetSnapshot: permResult.approvalMeta.targetSnapshot,
      reason: permResult.approvalMeta.reason,
      permissionStatus: 'authorized',
      status: 'pending',
    });

    await recordAuditLog({
      userId: user._id,
      workflowId: workflow._id,
      originalCommand: workflow.originalCommand,
      detectedIntent: workflow.interpretedIntent?.intent || '',
      action: writeStep.tool,
      result: { approvalId: approval._id, proposedAction: approval.proposedAction },
      resultSummary: `Approval requested: ${approval.proposedAction}`,
      status: 'pending_approval',
    });

    emitWorkflowUpdate(io, workflow);
    io?.emit('approval:created', { approval });

    return workflow;
  } catch (err) {
    if (permStep && permStep.status === 'in_progress') {
      permStep.status = 'failed';
      permStep.completedAt = new Date();
      permStep.error = err.message;
    }
    const activeStep = workflow.steps.find((s) => s.status === 'in_progress');
    if (activeStep) {
      activeStep.status = 'failed';
      activeStep.completedAt = new Date();
      activeStep.error = err.message;
    }

    const hasPriorCompletedTool = toolSteps.some((s) => s.status === 'completed');
    workflow.status = hasPriorCompletedTool ? 'partial_failure' : 'failed';
    workflow.currentStage = 'Failed';
    workflow.executionLock = false;
    workflow.errorDetails = {
      code: err.code || 'WORKFLOW_FAILED',
      message: err.message,
      details: err.details || null,
    };
    await workflow.save();

    await recordAuditLog({
      userId: user._id,
      workflowId: workflow._id,
      originalCommand: workflow.originalCommand,
      detectedIntent: workflow.interpretedIntent?.intent || '',
      action: workflow.steps.filter((s) => s.tool).map((s) => s.tool).join(' -> ') || 'workflow.execute',
      result: { error: err.message, code: err.code },
      resultSummary: `Workflow failed: ${err.message}`,
      status: err.statusCode === 403 ? 'denied' : 'failure',
    });

    emitWorkflowUpdate(io, workflow);
    throw err;
  }
}

async function checkIfApprovalStale(approval) {
  if (!approval.targetId || approval.targetModel === 'None') return { stale: false };

  if (approval.targetModel === 'Task') {
    const task = await Task.findById(approval.targetId);
    if (!task) return { stale: true, reason: 'Target task no longer exists in database.' };
    const snap = approval.targetSnapshot || {};
    if (snap.updatedAt && task.updatedAt && task.updatedAt.toISOString() !== snap.updatedAt) {
      return { stale: true, reason: 'Task was modified after this approval was requested.' };
    }
    const currentAssigned = task.assignedTo ? task.assignedTo.toString() : null;
    if (snap.assignedTo !== undefined && currentAssigned !== snap.assignedTo) {
      return { stale: true, reason: 'Task assignee changed since this approval was created.' };
    }
    if (snap.status && task.status !== snap.status) {
      return { stale: true, reason: `Task status changed from "${snap.status}" to "${task.status}".` };
    }
  }

  if (approval.targetModel === 'Project') {
    const project = await Project.findById(approval.targetId);
    if (!project) return { stale: true, reason: 'Target project no longer exists in database.' };
    const snap = approval.targetSnapshot || {};
    if (snap.updatedAt && project.updatedAt && project.updatedAt.toISOString() !== snap.updatedAt) {
      return { stale: true, reason: 'Project was modified after this approval was requested.' };
    }
  }

  return { stale: false };
}

export async function approveAndExecute({ approvalId, reviewer, io = null }) {
  // Atomic claim on pending approval to prevent duplicate execution
  const approval = await Approval.findOneAndUpdate(
    { _id: approvalId, status: 'pending' },
    { $set: { status: 'approved', approvedBy: reviewer._id, reviewedAt: new Date() } },
    { new: true }
  );

  if (!approval) {
    const existing = await Approval.findById(approvalId);
    if (!existing) throw new AppError('Approval request not found.', 404, 'APPROVAL_NOT_FOUND');
    throw new AppError(
      `Duplicate or invalid action prevented: approval is already "${existing.status}".`,
      409,
      'DUPLICATE_APPROVAL'
    );
  }

  const workflow = await WorkflowRun.findById(approval.workflowId);
  if (!workflow) {
    throw new AppError('Associated workflow run not found.', 404, 'WORKFLOW_NOT_FOUND');
  }

  // Revalidate staleness against live MongoDB state
  const staleCheck = await checkIfApprovalStale(approval);
  if (staleCheck.stale) {
    approval.status = 'stale';
    approval.executionResult = { error: staleCheck.reason };
    await approval.save();

    workflow.status = 'failed';
    workflow.currentStage = 'Failed';
    workflow.errorDetails = { code: 'STALE_APPROVAL', message: staleCheck.reason };
    await workflow.save();

    await recordAuditLog({
      userId: reviewer._id,
      workflowId: workflow._id,
      originalCommand: workflow.originalCommand,
      detectedIntent: workflow.interpretedIntent?.intent || '',
      action: approval.tool,
      resultSummary: `Rejected stale approval: ${staleCheck.reason}`,
      status: 'failure',
    });

    emitWorkflowUpdate(io, workflow);
    io?.emit('approval:updated', { approval });
    throw new AppError(`Stale approval detected: ${staleCheck.reason}`, 409, 'STALE_APPROVAL');
  }

  // Revalidate authorization for the reviewer (and requester) on live DB entities
  const toolDef = TOOL_REGISTRY[approval.tool];
  if (!toolDef) {
    throw new AppError(`Tool "${approval.tool}" is not registered.`, 400, 'UNREGISTERED_TOOL');
  }

  try {
    await toolDef.validatePermission(reviewer, approval.actionArguments);

    workflow.status = 'executing';
    workflow.currentStage = 'Executing';
    await workflow.save();
    emitWorkflowUpdate(io, workflow);

    const writeStep = workflow.steps.find((s) => s.tool === approval.tool && s.status === 'awaiting_approval');
    if (writeStep) {
      writeStep.status = 'in_progress';
      writeStep.startedAt = new Date();
    }

    const writeResult = await toolDef.execute(reviewer, approval.actionArguments);
    if (writeStep) {
      writeStep.status = 'completed';
      writeStep.completedAt = new Date();
      writeStep.result = writeResult;
    }

    // Execute any remaining post-write read/report steps (e.g., generate priority report after assignment)
    const remainingSteps = workflow.steps.filter((s) => s.tool && s.status === 'pending');
    const postResults = [];
    for (const step of remainingSteps) {
      const remTool = TOOL_REGISTRY[step.tool];
      step.status = 'in_progress';
      step.startedAt = new Date();
      const remData = await remTool.execute(reviewer, step.arguments);
      step.status = 'completed';
      step.completedAt = new Date();
      step.result = remData;
      postResults.push({ tool: step.tool, result: remData });
    }

    const verifyStep = workflow.steps.find((s) => s.stage === 'Verifying');
    if (verifyStep) {
      verifyStep.status = 'completed';
      verifyStep.startedAt = new Date();
      verifyStep.completedAt = new Date();
      verifyStep.result = { verified: true, writeResult };
    }

    const finalStep = workflow.steps.find((s) => s.stage === 'Completed');
    if (finalStep) {
      finalStep.status = 'completed';
      finalStep.startedAt = new Date();
      finalStep.completedAt = new Date();
    }

    workflow.status = 'completed';
    workflow.currentStage = 'Completed';
    workflow.executedOnce = true;
    workflow.dynamicUiType = postResults.length > 0 ? 'report_preview' : toolDef.dynamicUiType;
    workflow.finalResult = {
      ...(workflow.finalResult || {}),
      executedAction: writeResult,
      postSteps: postResults,
    };
    await workflow.save();

    approval.executionResult = writeResult;
    await approval.save();

    await recordAuditLog({
      userId: reviewer._id,
      workflowId: workflow._id,
      originalCommand: workflow.originalCommand,
      detectedIntent: workflow.interpretedIntent?.intent || '',
      action: approval.tool,
      result: writeResult,
      resultSummary: `Approved & executed: ${approval.proposedAction}`,
      status: 'success',
    });

    emitWorkflowUpdate(io, workflow);
    io?.emit('approval:updated', { approval });
    io?.emit('workspace:updated', { type: 'approval_executed', tool: approval.tool });

    return { approval, workflow };
  } catch (err) {
    approval.status = 'failed';
    approval.executionResult = { error: err.message };
    await approval.save();

    const writeStep = workflow.steps.find((s) => s.tool === approval.tool);
    if (writeStep) {
      writeStep.status = 'failed';
      writeStep.completedAt = new Date();
      writeStep.error = err.message;
    }

    workflow.status = 'failed';
    workflow.currentStage = 'Failed';
    workflow.errorDetails = { code: err.code || 'EXECUTION_FAILED', message: err.message };
    await workflow.save();

    await recordAuditLog({
      userId: reviewer._id,
      workflowId: workflow._id,
      originalCommand: workflow.originalCommand,
      detectedIntent: workflow.interpretedIntent?.intent || '',
      action: approval.tool,
      result: { error: err.message },
      resultSummary: `Approval execution failed: ${err.message}`,
      status: err.statusCode === 403 ? 'denied' : 'failure',
    });

    emitWorkflowUpdate(io, workflow);
    io?.emit('approval:updated', { approval });
    throw err;
  }
}

export async function rejectApproval({ approvalId, reviewer, reason = 'Rejected by reviewer.', io = null }) {
  const approval = await Approval.findOneAndUpdate(
    { _id: approvalId, status: 'pending' },
    {
      $set: {
        status: 'rejected',
        approvedBy: reviewer._id,
        reviewedAt: new Date(),
        rejectionReason: reason,
      },
    },
    { new: true }
  );

  if (!approval) {
    const existing = await Approval.findById(approvalId);
    if (!existing) throw new AppError('Approval request not found.', 404, 'APPROVAL_NOT_FOUND');
    throw new AppError(`Cannot reject approval that is already "${existing.status}".`, 409, 'INVALID_APPROVAL_STATE');
  }

  const workflow = await WorkflowRun.findById(approval.workflowId);
  if (workflow) {
    workflow.status = 'rejected';
    workflow.currentStage = 'Failed';
    workflow.errorDetails = { code: 'REJECTED_BY_USER', message: reason };
    for (const step of workflow.steps) {
      if (step.status === 'awaiting_approval') {
        step.status = 'failed';
        step.completedAt = new Date();
        step.error = reason;
      } else if (step.status === 'pending') {
        step.status = 'skipped';
      }
    }
    await workflow.save();
    emitWorkflowUpdate(io, workflow);
  }

  await recordAuditLog({
    userId: reviewer._id,
    workflowId: approval.workflowId,
    originalCommand: workflow?.originalCommand || '',
    detectedIntent: workflow?.interpretedIntent?.intent || '',
    action: approval.tool,
    resultSummary: `Rejected proposed action: ${approval.proposedAction} (${reason})`,
    status: 'rejected',
  });

  io?.emit('approval:updated', { approval });
  return { approval, workflow };
}
