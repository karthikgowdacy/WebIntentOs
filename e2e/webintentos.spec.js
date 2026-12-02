import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

const SCREENSHOT_DIR = path.resolve(
  'C:/Users/User/.gemini/antigravity/brain/b41eff7f-49d7-44fb-a00c-e5e31de109c6/e2e-screenshots-v2'
);

const TEST_PASS = 'WebIntent@2026';

test.beforeAll(() => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
});

async function loginAs(page, email, password = TEST_PASS) {
  await page.goto('/auth');
  await page.getByPlaceholder('name@webintentos.dev').fill(email);
  await page.getByPlaceholder('••••••••••••').fill(password);
  await page.getByRole('button', { name: /^Sign In$/i }).last().click();
  await expect(page).toHaveURL(/\/dashboard/);
}

async function logout(page) {
  await page.getByRole('button', { name: 'Logout' }).first().click();
  await expect(page).toHaveURL(/\/auth/);
}

test.describe('WebIntentOS Redesigned Enterprise UI E2E Verification', () => {
  test('Verifies redesigned UI across all pages, roles, AI Command Center, Workflows, Approvals, CRUD, Team, Help, Analytics, Audit, and Responsive breakpoints', async ({
    page,
  }) => {
    const pageErrors = [];
    const consoleErrors = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (!text.includes('503') && !text.includes('403') && !text.includes('401')) {
          consoleErrors.push(text);
        }
      }
    });

    // 1. Landing Page
    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: 'Your Intent. Our Intelligence. Real Execution.' })
    ).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01-landing.png'), fullPage: false });

    // 2. Auth Page: Interactive Google SSO modal, Forgot Password modal, Invalid login, Registration, Member/Manager/Admin login
    await page.getByRole('link', { name: /Get Started/i }).first().click();
    await expect(page).toHaveURL(/\/auth/);

    // Verify Google SSO modal works
    await page.getByRole('button', { name: /Continue with Google Workspace/i }).click();
    await expect(page.getByText('Google Workspace SSO')).toBeVisible();
    await page.getByRole('button', { name: /Continue with Email/i }).click();
    await expect(page.getByText('Google Workspace SSO')).toHaveCount(0);

    // Verify Forgot Password modal works
    await page.getByRole('button', { name: /Forgot password\?/i }).click();
    await expect(page.getByText('Workspace Password Recovery')).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByText('Workspace Password Recovery')).toHaveCount(0);

    // Invalid login error state
    await page.getByPlaceholder('name@webintentos.dev').fill('wrong@webintentos.dev');
    await page.getByPlaceholder('••••••••••••').fill('WrongPass123');
    await page.getByRole('button', { name: /^Sign In$/i }).last().click();
    await expect(page.getByText(/Invalid email or password/i)).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02-auth.png'), fullPage: false });

    // Registration flow
    await page.getByRole('button', { name: /^Register$/i }).click();
    const uniqueEmail = `qa.v2.${Date.now()}@webintentos.dev`;
    await page.getByPlaceholder('e.g., Arjun Deshmukh').fill('QA Redesign Tester');
    await page.getByPlaceholder('name@webintentos.dev').fill(uniqueEmail);
    await page.getByPlaceholder('••••••••••••').fill('QaSecure123');
    await page.getByRole('button', { name: /Create Account/i }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText(/QA Redesign Tester/i).first()).toBeVisible();
    await logout(page);

    // Login as Member, Manager, Admin (credentials not shown publicly in UI)
    await loginAs(page, 'rahul@webintentos.dev');
    await expect(page.getByText('Rahul Sharma').first()).toBeVisible();
    await logout(page);

    await loginAs(page, 'priya.manager@webintentos.dev');
    await expect(page.getByText('Priya Nair').first()).toBeVisible();
    await logout(page);

    await loginAs(page, 'aarav.admin@webintentos.dev');
    await expect(page.getByText('Aarav Mehta').first()).toBeVisible();

    // 3. Dashboard Rendering
    await expect(page.getByText('WebIntentOS Org').first()).toBeVisible();
    await expect(page.getByText('Total Projects')).toBeVisible();
    await expect(page.getByText('Activity Trends (7 Days)')).toBeVisible();
    await expect(page.locator('.recharts-responsive-container').first()).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03-dashboard.png'), fullPage: false });

    // 4. AI Command Center
    await page.getByRole('link', { name: 'AI Command Center' }).click();
    await expect(page).toHaveURL(/\/command/);
    await expect(
      page.getByRole('heading', { name: 'Tell WebIntentOS what you need done.' })
    ).toBeVisible();

    await page
      .getByPlaceholder('Tell WebIntentOS what you want to accomplish...')
      .fill('Find all overdue tasks.');
    await page.getByRole('button', { name: /^Execute$/i }).click();
    await expect(page.getByText('Gemini AI Service Unavailable')).toBeVisible();
    await page.getByRole('button', { name: 'Run with Deterministic NLU Fallback' }).click();
    await expect(page.getByText('Structured Execution Plan')).toBeVisible();
    await page.getByRole('button', { name: 'Run Workflow Plan' }).click();
    await expect(page.getByRole('heading', { name: 'Overdue Tasks & Responsible Employees' })).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04-command-center.png'), fullPage: false });

    // 5. Workflow Visualization (/workflows)
    await page.getByRole('link', { name: 'Inspect Full Timeline' }).click();
    await expect(page).toHaveURL(/\/workflows\//);
    await expect(page.getByRole('heading', { name: 'Workflow Visualization' })).toBeVisible();
    await expect(page.getByText('Intent Received').first()).toBeVisible();
    await expect(page.getByText('Verifying').first()).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '05-workflows.png'), fullPage: false });

    // 6. Task Assignment via Approval Center + Confirmation Dialog -> Verify MongoDB updated
    await page.getByRole('link', { name: 'AI Command Center' }).click();
    await page
      .getByPlaceholder('Tell WebIntentOS what you want to accomplish...')
      .fill('Assign task 15 to Rahul.');
    await page.getByRole('button', { name: /^Execute$/i }).click();
    await page.getByRole('button', { name: 'Run with Deterministic NLU Fallback' }).click();
    await page.getByRole('button', { name: 'Run Workflow Plan' }).click();
    await expect(page.getByText('Human Confirmation Required')).toBeVisible();

    await page.getByRole('link', { name: /Approvals/i }).click();
    await expect(page).toHaveURL(/\/approvals/);
    const task15Card = page.locator('div.surface-card', { hasText: 'Assign Task #15' }).first();
    await expect(task15Card.getByRole('button', { name: /^Approve$/i })).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '06-approvals.png'), fullPage: false });

    // Click Approve -> Confirm in dialog
    await task15Card.getByRole('button', { name: /^Approve$/i }).click();
    await page.getByRole('button', { name: 'Confirm Approve' }).click();
    await expect(page.getByText(/Action approved, executed, and verified in MongoDB/i)).toBeVisible();

    // Verify Task #15 assignee in /tasks
    await page.getByRole('link', { name: 'Tasks', exact: true }).click();
    await expect(page).toHaveURL(/\/tasks/);
    await page.getByPlaceholder('Search by #number, title, or description...').fill('15');
    await page.getByRole('button', { name: /^Search$/i }).click();
    await expect(page.locator('tbody tr', { hasText: '#15' }).first()).toContainText('Rahul Sharma');

    // 7. Rejection Flow ("Mark task 20 as completed.") -> Reject via Confirmation Dialog -> Verify MongoDB unchanged
    await page.getByRole('link', { name: 'AI Command Center' }).click();
    await page
      .getByPlaceholder('Tell WebIntentOS what you want to accomplish...')
      .fill('Mark task 20 as completed.');
    await page.getByRole('button', { name: /^Execute$/i }).click();
    await page.getByRole('button', { name: 'Run with Deterministic NLU Fallback' }).click();
    await page.getByRole('button', { name: 'Run Workflow Plan' }).click();

    await page.getByRole('link', { name: /Approvals/i }).click();
    const task20Card = page.locator('div.surface-card', { hasText: 'Update Task #20' }).first();
    await task20Card.getByRole('button', { name: /^Reject$/i }).click();
    await page.getByRole('button', { name: 'Confirm Reject' }).click();
    await expect(page.getByText(/Proposed action rejected/i)).toBeVisible();

    await page.getByRole('link', { name: 'Tasks', exact: true }).click();
    await page.getByPlaceholder('Search by #number, title, or description...').fill('20');
    await page.getByRole('button', { name: /^Search$/i }).click();
    await expect(page.locator('tbody tr', { hasText: '#20' }).first().locator('select')).toHaveValue('Todo');

    // 8. Permission Denial (Member attempting "Delete project Alpha.")
    await logout(page);
    await loginAs(page, 'rahul@webintentos.dev');
    await page.getByRole('link', { name: 'AI Command Center' }).click();
    await page
      .getByPlaceholder('Tell WebIntentOS what you want to accomplish...')
      .fill('Delete project Alpha.');
    await page.getByRole('button', { name: /^Execute$/i }).click();
    await page.getByRole('button', { name: 'Run with Deterministic NLU Fallback' }).click();
    await page.getByRole('button', { name: 'Run Workflow Plan' }).click();
    await expect(
      page.locator('div.surface-card', { hasText: 'Execution Failed' }).getByText(/Only Admins can delete projects/i)
    ).toBeVisible();

    await logout(page);
    await loginAs(page, 'aarav.admin@webintentos.dev');

    // 9. Project CRUD (Grid + Table toggle)
    await page.getByRole('link', { name: 'Projects', exact: true }).click();
    await page.getByRole('button', { name: 'New Project' }).click();
    const projectModalForm = page.locator('div.fixed.inset-0 form');
    await projectModalForm.locator('input[type="text"]').first().fill('QA Enterprise Project');
    await projectModalForm.locator('textarea').fill('Redesigned UI project CRUD check');
    await projectModalForm.getByRole('button', { name: 'Create Project' }).click();
    await expect(page.getByRole('link', { name: 'QA Enterprise Project' })).toBeVisible();

    await page.getByRole('button', { name: 'Table' }).click();
    await expect(page.getByRole('link', { name: 'QA Enterprise Project' })).toBeVisible();
    await page.getByRole('button', { name: 'Grid' }).click();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '07-projects.png'), fullPage: false });

    const projCard = page.locator('div.surface-card', { hasText: 'QA Enterprise Project' }).first();
    await projCard.getByTitle('Delete project').click();
    await page.locator('div.fixed.inset-0').getByRole('button', { name: 'Delete Project', exact: true }).click();
    await expect(page.getByRole('link', { name: 'QA Enterprise Project' })).toHaveCount(0);

    // 10. Task CRUD (Table + Kanban)
    await page.getByRole('link', { name: 'Tasks', exact: true }).click();
    await page.getByRole('button', { name: 'New Task' }).click();
    const taskModalForm = page.locator('div.fixed.inset-0 form');
    await taskModalForm.locator('input[type="text"]').first().fill('QA Enterprise Task');
    await taskModalForm.getByRole('button', { name: 'Create Task' }).click();
    await expect(page.getByText('QA Enterprise Task', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Kanban' }).click();
    await expect(page.getByText('QA Enterprise Task', { exact: true })).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '08-tasks-kanban.png'), fullPage: false });
    await page.getByRole('button', { name: 'Table' }).click();

    const taskRow = page.locator('tbody tr', { hasText: 'QA Enterprise Task' }).first();
    await taskRow.getByTitle('Delete task').click();
    await page.locator('div.fixed.inset-0').getByRole('button', { name: 'Delete Task', exact: true }).click();
    await expect(page.getByText('QA Enterprise Task', { exact: true })).toHaveCount(0);

    // 11. Team & Help & Analytics & Activity History
    await page.getByRole('link', { name: 'Team', exact: true }).click();
    await expect(page).toHaveURL(/\/team/);
    await expect(page.getByRole('heading', { name: 'Team & Organization' })).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '09-team.png'), fullPage: false });

    await page.getByRole('link', { name: 'Help', exact: true }).click();
    await expect(page).toHaveURL(/\/help/);
    await expect(page.getByText('Role-Based Permission Matrix')).toBeVisible();

    await page.getByRole('link', { name: 'Analytics', exact: true }).click();
    await expect(page).toHaveURL(/\/analytics/);
    await expect(page.getByText('Task Completion Trends (14 Days)')).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '10-analytics.png'), fullPage: false });

    await page.getByRole('link', { name: 'Activity History', exact: true }).click();
    await expect(page).toHaveURL(/\/activity/);
    await page.getByRole('button', { name: 'Timeline' }).click();
    await expect(page.getByText(/Approved & executed: Assign Task #15/i).first()).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '11-activity.png'), fullPage: false });

    // 12. Responsive Breakpoints (1280px, 768px, 390px, 360px)
    for (const vp of [
      { width: 1280, height: 800 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
      { width: 360, height: 800 },
    ]) {
      await page.setViewportSize(vp);
      const overflow = await page.evaluate(() => ({
        width: window.innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
      }));
      expect(overflow.scrollWidth, `Viewport ${vp.width} overflowed`).toBeLessThanOrEqual(
        overflow.width + 1
      );
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Open navigation' }).click();
    await page.getByRole('link', { name: 'Dashboard', exact: true }).last().click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText('Activity Trends (7 Days)')).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '12-mobile-dashboard.png'), fullPage: false });

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
