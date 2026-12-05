import { Project } from '../models/Project.js';

export function isAdmin(user) {
  return user?.role === 'Admin';
}

export function isManager(user) {
  return user?.role === 'Manager';
}

export function isMember(user) {
  return user?.role === 'Member';
}

export function isProjectMember(user, project) {
  if (!user || !project) return false;
  if (Boolean(user.isDemo) !== Boolean(project.isDemo)) return false;
  if (user.isDemo && user.workspaceId !== project.workspaceId) return false;
  const uid = user._id.toString();
  const ownerId = project.ownerId?._id ? project.ownerId._id.toString() : project.ownerId?.toString();
  if (ownerId === uid) return true;
  return (project.members || []).some((m) => (m._id ? m._id.toString() : m.toString()) === uid);
}

export function canAccessProject(user, project) {
  if (!user || !project) return false;
  if (Boolean(user.isDemo) !== Boolean(project.isDemo)) return false;
  if (user.isDemo && user.workspaceId !== project.workspaceId) return false;
  if (isAdmin(user)) return true;
  return isProjectMember(user, project);
}

export function canManageProject(user, project) {
  if (!user || !project) return false;
  if (Boolean(user.isDemo) !== Boolean(project.isDemo)) return false;
  if (user.isDemo && user.workspaceId !== project.workspaceId) return false;
  if (isAdmin(user)) return true;
  if (isManager(user)) return isProjectMember(user, project);
  return false;
}

export function canCreateProject(user) {
  return isAdmin(user) || isManager(user);
}

export function canDeleteProject(user, project) {
  if (!user || !project) return false;
  if (Boolean(user.isDemo) !== Boolean(project.isDemo)) return false;
  if (user.isDemo && user.workspaceId !== project.workspaceId) return false;
  if (isAdmin(user)) return true;
  // Managers cannot delete projects unless strictly Admin; prompt Section 9:
  // ADMIN: Create and delete projects. Command 7: "Validate role and ownership"
  if (!project) return false;
  return false;
}

export function canCreateTask(user, project) {
  if (!user || !project) return false;
  if (Boolean(user.isDemo) !== Boolean(project.isDemo)) return false;
  if (user.isDemo && user.workspaceId !== project.workspaceId) return false;
  if (isAdmin(user)) return true;
  if (isManager(user)) return isProjectMember(user, project);
  return false;
}

export function canAssignTask(user, project) {
  if (!user || !project) return false;
  if (Boolean(user.isDemo) !== Boolean(project.isDemo)) return false;
  if (user.isDemo && user.workspaceId !== project.workspaceId) return false;
  if (isAdmin(user)) return true;
  if (isManager(user)) return isProjectMember(user, project);
  return false;
}

export function canDeleteTask(user, project) {
  if (!user || !project) return false;
  if (Boolean(user.isDemo) !== Boolean(project.isDemo)) return false;
  if (user.isDemo && user.workspaceId !== project.workspaceId) return false;
  if (isAdmin(user)) return true;
  if (isManager(user)) return isProjectMember(user, project);
  return false;
}

export function canViewTask(user, task, project) {
  if (!user || !task || !project) return false;
  if (Boolean(user.isDemo) !== Boolean(project.isDemo)) return false;
  if (user.isDemo && user.workspaceId !== project.workspaceId) return false;
  if (isAdmin(user)) return true;
  const uid = user._id.toString();
  const assignedId = task.assignedTo?._id ? task.assignedTo._id.toString() : task.assignedTo?.toString();
  if (assignedId === uid) return true;
  if ((isManager(user) || isMember(user)) && isProjectMember(user, project)) return true;
  return false;
}

export function canUpdateTaskStatus(user, task, project) {
  if (!user || !task || !project) return false;
  if (Boolean(user.isDemo) !== Boolean(project.isDemo)) return false;
  if (user.isDemo && user.workspaceId !== project.workspaceId) return false;
  if (isAdmin(user)) return true;
  if (isManager(user) && isProjectMember(user, project)) return true;
  const uid = user._id.toString();
  const assignedId = task.assignedTo?._id ? task.assignedTo._id.toString() : task.assignedTo?.toString();
  return assignedId === uid;
}

export function canUpdateTaskDetails(user, task, project) {
  if (!user || !task || !project) return false;
  if (Boolean(user.isDemo) !== Boolean(project.isDemo)) return false;
  if (user.isDemo && user.workspaceId !== project.workspaceId) return false;
  if (isAdmin(user)) return true;
  if (isManager(user) && isProjectMember(user, project)) return true;
  return false;
}

export async function getAccessibleProjectIds(user) {
  if (user?.isDemo) {
    const projects = await Project.find({ isDemo: true, workspaceId: user.workspaceId }).select('_id');
    if (isAdmin(user)) return projects.map((p) => p._id);
    return (await Project.find({
      isDemo: true,
      workspaceId: user.workspaceId,
      $or: [{ ownerId: user._id }, { members: user._id }],
    }).select('_id')).map((p) => p._id);
  }

  if (isAdmin(user)) {
    const projects = await Project.find({ isDemo: { $ne: true } }).select('_id');
    return projects.map((p) => p._id);
  }
  const projects = await Project.find({
    isDemo: { $ne: true },
    $or: [{ ownerId: user._id }, { members: user._id }],
  }).select('_id');
  return projects.map((p) => p._id);
}
