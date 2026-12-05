export function workspaceRecordFilter(user) {
  if (user?.isDemo) {
    return { isDemo: true, workspaceId: user.workspaceId };
  }
  return { isDemo: { $ne: true } };
}

export function workspaceUserFilter(user) {
  if (user?.isDemo) {
    return { isDemo: true, workspaceId: user.workspaceId, status: 'active' };
  }
  return { isDemo: { $ne: true }, status: 'active' };
}
