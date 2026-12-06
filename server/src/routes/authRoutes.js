import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { recordAuditLog } from '../utils/auditLogger.js';
import crypto from 'crypto';
import { OAuth2Client } from 'google-auth-library';
import { ensureDemoWorkspace, resetDemoWorkspace, getDemoWorkspaceId, DEMO_ROLES } from '../services/demoSeedService.js';
import { ensureProductionWorkspace, ensureProductionMembership, PRODUCTION_WORKSPACE_ID } from '../services/workspaceService.js';
import { WorkspaceMembership } from '../models/WorkspaceMembership.js';
import { Notification } from '../models/Notification.js';

const router = express.Router();

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
    .regex(/[a-z]/, 'Password must include at least one lowercase letter')
    .regex(/[0-9]/, 'Password must include at least one number'),
  jobTitle: z.string().trim().max(80).optional(),
  department: z.string().trim().max(80).optional(),
  requestedRole: z.enum(['Member', 'Manager']).optional().default('Member'),
  reason: z.string().trim().min(10).max(1000).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

const evaluatorRoleSchema = z.object({ role: z.enum(DEMO_ROLES) });

const googleCompletionCodes = new Map();

function consumeGoogleCompletionCode(code) {
  const entry = googleCompletionCodes.get(code);
  if (!entry) return null;
  googleCompletionCodes.delete(code);
  if (entry.expiresAt < Date.now()) return null;
  return entry;
}

function signToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), role: user.role },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

router.post(
  '/register',
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const { name, email, password, jobTitle, department, requestedRole, reason } = req.body;

    const existing = await User.findOne({ email });
    if (existing) {
      throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(password, 10);

    await ensureProductionWorkspace();
    // Public self-registration is strictly scoped to 'Member' to prevent privilege escalation
    const user = await User.create({
      name,
      email,
      passwordHash,
      role: 'Member',
      workspaceId: PRODUCTION_WORKSPACE_ID,
      jobTitle: jobTitle || 'Product Engineer',
      department: department || 'Engineering',
      status: 'pending',
    });

    await WorkspaceMembership.create({
      userId: user._id,
      workspaceId: PRODUCTION_WORKSPACE_ID,
      role: 'Member',
      requestedRole,
      status: 'pending',
      requestedAt: new Date(),
      reviewComment: reason || '',
      isDemo: false,
    });

    const productionAdmins = await User.find({ role: 'Admin', status: 'active', isDemo: { $ne: true } }).select('_id');
    if (productionAdmins.length) {
      await Notification.insertMany(productionAdmins.map((admin) => ({
        userId: admin._id,
        type: 'role_request_submitted',
        title: 'New membership request',
        message: `${name} requested ${requestedRole} access.`,
        isDemo: false,
        workspaceId: PRODUCTION_WORKSPACE_ID,
      })));
    }

    await recordAuditLog({
      userId: user._id,
      action: 'membership.request',
      result: { requestedRole, status: 'pending' },
      resultSummary: `Submitted ${requestedRole} membership request for Admin approval`,
      status: 'pending_approval',
      metadata: { isDemo: false, workspaceId: PRODUCTION_WORKSPACE_ID },
      isDemo: false,
      workspaceId: PRODUCTION_WORKSPACE_ID,
    });

    req.app.get('io')?.emit('membership:created', { userId: user._id, requestedRole });
    res.status(201).json({
      success: true,
      data: { pendingApproval: true, requestedRole, user: user.toJSON() },
    });
  })
);

router.post(
  '/login',
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;

    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    if (user.status !== 'active') {
      throw new AppError('Account is inactive. Contact an administrator.', 403, 'ACCOUNT_INACTIVE');
    }

    const isMatch = user.passwordHash
      ? await bcrypt.compare(password, user.passwordHash)
      : false;
    if (!isMatch) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const token = signToken(user);

    await recordAuditLog({
      userId: user._id,
      action: 'auth.login',
      result: { email: user.email, role: user.role },
      resultSummary: `${user.name} (${user.role}) signed in`,
      status: 'success',
    });

    res.json({
      success: true,
      data: {
        token,
        user: user.toJSON(),
      },
    });
  })
);

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: {
        user: req.user.toJSON(),
      },
    });
  })
);

function setOAuthStateCookie(res, state) {
  const secure = env.nodeEnv === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `webintentos_oauth_state=${encodeURIComponent(state)}; HttpOnly; SameSite=Lax; Path=/api/auth/google; Max-Age=600${secure}`
  );
}

function clearOAuthStateCookie(res) {
  const secure = env.nodeEnv === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `webintentos_oauth_state=; HttpOnly; SameSite=Lax; Path=/api/auth/google; Max-Age=0${secure}`
  );
}

router.get('/google', asyncHandler(async (req, res) => {
  if ((!env.googleClientId || !env.googleClientSecret) && !req.app.get('googleOAuthOverride')) {
    throw new AppError('Google OAuth is not configured on the server.', 503, 'GOOGLE_OAUTH_NOT_CONFIGURED');
  }

  const state = crypto.randomBytes(32).toString('hex');
  setOAuthStateCookie(res, state);
  const client = req.app.get('googleOAuthOverride')?.client || new OAuth2Client(
    env.googleClientId,
    env.googleClientSecret,
    env.googleRedirectUri
  );
  const authorizationUrl = client.generateAuthUrl
    ? client.generateAuthUrl({
        access_type: 'offline',
        prompt: 'select_account',
        scope: ['openid', 'email', 'profile'],
        state,
        redirect_uri: env.googleRedirectUri,
      })
    : null;

  if (!authorizationUrl) {
    throw new AppError('Google OAuth client could not generate an authorization URL.', 500, 'GOOGLE_OAUTH_ERROR');
  }
  res.redirect(302, authorizationUrl);
}));

router.get('/google/callback', asyncHandler(async (req, res) => {
  clearOAuthStateCookie(res);
  const clientUrl = env.clientUrl.split(',')[0].trim().replace(/\/+$/, '');

  if (req.query.error) {
    const reason = req.query.error === 'access_denied' ? 'cancelled' : 'google_error';
    return res.redirect(302, `${clientUrl}/auth?google_error=${reason}`);
  }

  const returnedState = typeof req.query.state === 'string' ? req.query.state : '';
  const savedState = readCookie(req, 'webintentos_oauth_state');
  if (!returnedState || !savedState || returnedState.length !== savedState.length ||
      !crypto.timingSafeEqual(Buffer.from(returnedState), Buffer.from(savedState))) {
    throw new AppError('Invalid or expired OAuth state.', 400, 'INVALID_OAUTH_STATE');
  }

  if (typeof req.query.code !== 'string' || !req.query.code) {
    throw new AppError('Google did not return an authorization code.', 400, 'INVALID_OAUTH_RESPONSE');
  }

  const client = req.app.get('googleOAuthOverride')?.client || new OAuth2Client(
    env.googleClientId,
    env.googleClientSecret,
    env.googleRedirectUri
  );
  const tokenResponse = await client.getToken(req.query.code);
  const idToken = tokenResponse.tokens?.id_token;
  if (!idToken) {
    throw new AppError('Google did not return a valid ID token.', 401, 'GOOGLE_ID_TOKEN_MISSING');
  }

  const ticket = await client.verifyIdToken({
    idToken,
    audience: env.googleClientId,
  });
  const payload = ticket.getPayload();
  if (!payload?.sub || !payload.email || payload.email_verified !== true) {
    throw new AppError('Google identity could not be verified securely.', 401, 'GOOGLE_IDENTITY_INVALID');
  }

  const googleId = payload.sub;
  const email = String(payload.email).trim().toLowerCase();
  const name = typeof payload.name === 'string' && payload.name.trim()
    ? payload.name.trim()
    : typeof payload.given_name === 'string' && payload.given_name.trim()
      ? payload.given_name.trim()
      : email.split('@')[0];

  let user = await User.findOne({ googleId });
  let newlyRegistered = false;
  let pendingRegistration = false;

  if (!user) {
    user = await User.findOne({ email });
    if (user) {
      if (user.status !== 'active') {
        throw new AppError('This account is inactive. Contact an administrator.', 403, 'ACCOUNT_INACTIVE');
      }
      if (user.googleId && user.googleId !== googleId) {
        throw new AppError('This email is linked to a different Google account.', 409, 'GOOGLE_ACCOUNT_CONFLICT');
      }
      user.googleId = googleId;
      user.googleEmail = email;
      user.authProviders = Array.from(new Set([...(user.authProviders || []), 'google']));
      await user.save();
    } else {
      await ensureProductionWorkspace();
      user = await User.create({
        name,
        email,
        role: 'Member',
        googleId,
        googleEmail: email,
        authProviders: ['google'],
        jobTitle: 'Product Engineer',
        department: 'Engineering',
        status: 'pending',
        workspaceId: PRODUCTION_WORKSPACE_ID,
      });
      await WorkspaceMembership.create({
        userId: user._id,
        workspaceId: PRODUCTION_WORKSPACE_ID,
        role: 'Member',
        requestedRole: 'Member',
        status: 'pending',
        requestedAt: new Date(),
        isDemo: false,
      });
      await Notification.create({
        userId: user._id,
        type: 'role_request_submitted',
        title: 'Membership request submitted',
        message: 'Your Member membership request is pending Admin approval.',
        isDemo: false,
        workspaceId: PRODUCTION_WORKSPACE_ID,
      });
      const productionAdmins = await User.find({ role: 'Admin', status: 'active', isDemo: { $ne: true } }).select('_id');
      if (productionAdmins.length) {
        await Notification.insertMany(productionAdmins.map((admin) => ({
          userId: admin._id,
          type: 'role_request_submitted',
          title: 'New Google membership request',
          message: `${name} requested Member access with Google.`,
          isDemo: false,
          workspaceId: PRODUCTION_WORKSPACE_ID,
        })));
      }
      req.app.get('io')?.emit('membership:created', { userId: user._id, requestedRole: 'Member' });
      newlyRegistered = true;
      pendingRegistration = true;
    }
  }

  if (pendingRegistration) {
    return res.redirect(302, `${clientUrl}/auth?registration_pending=1`);
  }

  if (user.status !== 'active') {
    throw new AppError('This account is inactive. Contact an administrator.', 403, 'ACCOUNT_INACTIVE');
  }

  const token = signToken(user);
  const completionCode = crypto.randomBytes(32).toString('hex');
  googleCompletionCodes.set(completionCode, {
    token,
    userId: user._id.toString(),
    expiresAt: Date.now() + 60 * 1000,
  });

  await recordAuditLog({
    userId: user._id,
    action: newlyRegistered ? 'auth.google.register' : 'auth.google.login',
    result: { email: user.email, googleId, role: user.role },
    resultSummary: `${newlyRegistered ? 'Registered' : 'Signed in'} ${user.name} (${user.role}) with Google`,
    status: 'success',
  });

  return res.redirect(302, `${clientUrl}/auth/google/callback?code=${encodeURIComponent(completionCode)}`);
}));

router.post('/google/logout', asyncHandler(async (_req, res) => {
  res.setHeader('Set-Cookie', 'webintentos_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
  res.json({ success: true, data: { loggedOut: true } });
}));

router.post(
  '/google/complete',
  validateBody(z.object({ code: z.string().min(32).max(128) })),
  asyncHandler(async (req, res) => {
    const entry = consumeGoogleCompletionCode(req.body.code);
    if (!entry) {
      throw new AppError('Google authentication session is invalid or expired.', 400, 'GOOGLE_COMPLETION_INVALID');
    }

    const user = await User.findById(entry.userId);
    if (!user || user.status !== 'active') {
      throw new AppError('User account is unavailable.', 401, 'ACCOUNT_INACTIVE');
    }

    res.json({
      success: true,
      data: {
        token: entry.token,
        user: user.toJSON(),
      },
    });
  })
);

router.post(
  '/demo/login',
  validateBody(evaluatorRoleSchema),
  asyncHandler(async (req, res) => {
    if (!env.demoAccessEnabled) {
      throw new AppError('Evaluator demo access is disabled.', 403, 'DEMO_ACCESS_DISABLED');
    }

    await ensureDemoWorkspace();
    const emailByRole = {
      Admin: 'evaluator.admin@demo.webintentos.local',
      Manager: 'evaluator.manager@demo.webintentos.local',
      Member: 'evaluator.member@demo.webintentos.local',
    };
    const role = req.body.role;
    const user = await User.findOne({
      email: emailByRole[role], role, isDemo: true,
      workspaceId: getDemoWorkspaceId(), status: 'active',
    });
    if (!user) {
      throw new AppError('The requested demo account is unavailable.', 503, 'DEMO_ACCOUNT_UNAVAILABLE');
    }

    const token = signToken(user);
    await recordAuditLog({
      userId: user._id,
      action: 'auth.demoLogin',
      result: { role: user.role, workspaceId: user.workspaceId },
      resultSummary: `Evaluator accessed dedicated demo workspace as ${user.role}`,
      status: 'success',
      metadata: { isDemo: true, workspaceId: user.workspaceId },
    });

    res.json({ success: true, data: { token, user: user.toJSON(), workspace: getDemoWorkspaceId() } });
  })
);

router.post(
  '/demo/reset',
  requireAuth,
  asyncHandler(async (req, res) => {
    if (!env.demoResetEnabled) {
      throw new AppError('Demo reset is disabled.', 403, 'DEMO_RESET_DISABLED');
    }
    if (!req.user.isDemo || req.user.workspaceId !== getDemoWorkspaceId()) {
      throw new AppError('Only demo workspace users may reset demo data.', 403, 'FORBIDDEN');
    }
    if (req.user.role !== 'Admin') {
      throw new AppError('Only the Demo Administrator can reset the demo workspace.', 403, 'FORBIDDEN');
    }

    const summary = await resetDemoWorkspace();
    const recreatedAdmin = await User.findOne({
      email: 'evaluator.admin@demo.webintentos.local',
      role: 'Admin', isDemo: true,
      workspaceId: getDemoWorkspaceId(), status: 'active',
    });
    const token = recreatedAdmin ? signToken(recreatedAdmin) : null;
    res.json({ success: true, data: { summary, token, user: recreatedAdmin?.toJSON() } });
  })
);

function readCookie(req, name) {
  const match = (req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export default router;
