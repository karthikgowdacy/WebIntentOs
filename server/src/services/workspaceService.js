import { Workspace } from '../models/Workspace.js';
import { WorkspaceMembership } from '../models/WorkspaceMembership.js';
import { User } from '../models/User.js';

export const PRODUCTION_WORKSPACE_ID = 'webintentos-company';

export async function ensureProductionWorkspace() {
  await Workspace.findOneAndUpdate(
    { slug: 'webintentos-company' },
    { $setOnInsert: { name: 'WebIntentOS Company Workspace', slug: 'webintentos-company', isDemo: false } },
    { upsert: true, new: true }
  );
}

export function getWorkspaceId(user) {
  if (user?.isDemo) return user.workspaceId;
  return PRODUCTION_WORKSPACE_ID;
}

export async function normalizeProductionWorkspaceUsers() {
  await ensureProductionWorkspace();
  const users = await User.find({ isDemo: { $ne: true } });
  for (const user of users) {
    await ensureProductionMembership(user);
    if (user.workspaceId !== PRODUCTION_WORKSPACE_ID) {
      user.workspaceId = PRODUCTION_WORKSPACE_ID;
      await user.save();
    }
  }
}

export async function ensureProductionMembership(user) {
  if (!user || user.isDemo) return null;
  await ensureProductionWorkspace();
  return WorkspaceMembership.findOneAndUpdate(
    { userId: user._id, workspaceId: PRODUCTION_WORKSPACE_ID },
    {
      $setOnInsert: {
        role: user.role,
        requestedRole: null,
        status: user.status === 'active' ? 'active' : 'pending',
        isDemo: false,
      },
    },
    { upsert: true, new: true }
  );
}
