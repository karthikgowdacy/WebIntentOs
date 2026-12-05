import { AuditLog } from '../models/AuditLog.js';

export async function recordAuditLog({
  userId,
  workflowId = null,
  originalCommand = '',
  detectedIntent = '',
  action,
  result = null,
  resultSummary = '',
  status = 'success',
  metadata = {},
  isDemo = false,
  workspaceId = null,
}) {
  try {
    return await AuditLog.create({
      userId,
      workflowId,
      originalCommand,
      detectedIntent,
      action,
      result,
      resultSummary,
      status,
      metadata,
      isDemo,
      workspaceId,
      timestamp: new Date(),
    });
  } catch (err) {
    console.error('[AuditLog] Failed to persist audit entry:', err.message);
    return null;
  }
}
