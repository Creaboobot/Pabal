import { expect, type Page, test } from "@playwright/test";

type SmokeRoute = {
  assert?: (page: Page) => Promise<void>;
  path: string;
  heading?: string | RegExp;
};

const reviewCriticalRoutes: SmokeRoute[] = [
  { path: "/today", heading: "Today", assert: expectTodayWorkflow },
  { path: "/capture", heading: "Capture", assert: expectCaptureWorkflow },
  { path: "/search?q=Anna", heading: "Search" },
  { path: "/people", heading: "People" },
  { path: "/people/companies", heading: "Companies" },
  { path: "/meetings", heading: "Meetings" },
  { path: "/notes", heading: "Notes" },
  { path: "/voice-notes", heading: "Voice notes", assert: expectVoiceNotesWorkflow },
  { path: "/tasks", heading: "Tasks", assert: expectTasksWorkflow },
  { path: "/commitments", heading: "Commitments", assert: expectCommitmentsWorkflow },
  { path: "/opportunities", heading: "Opportunities", assert: expectOpportunitiesWorkflow },
  { path: "/proposals", heading: "Suggested updates", assert: expectSuggestedUpdatesWorkflow },
  { path: "/settings", heading: "Settings" },
  { path: "/settings/workspace", heading: "Workspace" },
  { path: "/settings/members", heading: "Members" },
  { path: "/settings/features", heading: "Features", assert: expectFeatureReadinessWorkflow },
  { path: "/settings/integrations", heading: "Integrations" },
  { path: "/settings/billing", heading: /Billing/i },
  { path: "/settings/governance", heading: "Governance" },
  { path: "/settings/privacy", heading: "Privacy" },
  { path: "/settings/archive", heading: "Archive" },
];

const deterministicDeepRoutes: SmokeRoute[] = [
  { path: "/people/demo-person-anna", heading: "Anna" },
  {
    path: "/people/companies/demo-company-nordic-industrials",
    heading: "Nordic Industrials",
  },
  {
    path: "/meetings/demo-meeting-grid-modernization/prep",
    heading: /Prep|brief|Grid/i,
  },
  {
    path: "/proposals/demo-ai-proposal-plm-teams-copilot",
    heading: /PLM|Copilot/i,
  },
  {
    path: "/voice-notes/demo-voice-note-grid-follow-up",
    heading: "Grid partner follow-up dictation",
    assert: expectVoiceNoteDetailWorkflow,
  },
];

async function expectSectionHeading(page: Page, name: string | RegExp) {
  const heading = page.getByRole("heading", {
    level: 2,
    name,
    ...(typeof name === "string" ? { exact: true } : {})
  });

  await expect(heading.first()).toBeVisible();
}

async function expectSmokeRoute(page: Page, route: SmokeRoute) {
  const response = await page.goto(route.path);

  expect(response?.status(), `${route.path} HTTP status`).toBeLessThan(400);
  await expect(page).not.toHaveURL(/\/sign-in/);
  await expect(page.getByRole("navigation", { name: "Primary" })).toBeVisible();

  const heading = page.getByRole("heading", { level: 1 }).first();
  await expect(heading).toBeVisible();
  if (route.heading) {
    await expect(heading).toContainText(route.heading);
  }

  await expect(page.locator("body")).not.toContainText(
    "This page could not be found",
  );
  await expect(page.locator("body")).not.toContainText("Application error");

  if (route.assert) {
    await route.assert(page);
  }
}

async function expectTodayWorkflow(page: Page) {
  await expectSectionHeading(page, "Tasks");
  await expectSectionHeading(page, "Meetings");
  await expectSectionHeading(page, "Relationship attention");
  await expectSectionHeading(page, "Suggested updates");
  await expectSectionHeading(page, "Unified action attention");
  await expect(
    page.getByRole("link", { name: "Review suggested updates" }),
  ).toBeVisible();
}

async function expectCaptureWorkflow(page: Page) {
  await expectSectionHeading(page, "Meeting");
  await expectSectionHeading(page, "Pasted meeting note");
  await expectSectionHeading(page, "General note");
  await expectSectionHeading(page, "Voice note");
  await expectSectionHeading(page, "Current capture memory");
}

async function expectVoiceNotesWorkflow(page: Page) {
  await expectSectionHeading(page, "Transcript review");
  await expect(page.getByText(/Raw audio is not retained by default/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Grid partner follow-up dictation" })).toBeVisible();
}

async function expectTasksWorkflow(page: Page) {
  await expect(page.getByText(/unified action area/i)).toBeVisible();
  await expectSectionHeading(page, "Action boundaries");
  await expect(page.getByText("Review PLM RACI outline with Anna")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open commitment ledger" })).toBeVisible();
}

async function expectCommitmentsWorkflow(page: Page) {
  await expect(page.getByText(/promise ledger behind the Tasks action area/i)).toBeVisible();
  await expectSectionHeading(page, "Manual commitment workflow");
  await expect(page.getByText("Send PLM governance RACI outline")).toBeVisible();
}

async function expectOpportunitiesWorkflow(page: Page) {
  await expectSectionHeading(page, "Needs under review");
  await expectSectionHeading(page, "Active capabilities");
  await expectSectionHeading(page, "Latest needs");
  await expectSectionHeading(page, "Latest capabilities");
  await expect(page.getByRole("link", { name: "View needs" })).toBeVisible();
  await expect(page.getByRole("link", { name: "View capabilities" })).toBeVisible();
  await expect(page.getByRole("link", { name: /introduction/i })).toHaveCount(0);
}

async function expectSuggestedUpdatesWorkflow(page: Page) {
  await expectSectionHeading(page, "Review boundary");
  await expect(page.getByText(/Approving an item records your review decision only/)).toBeVisible();
}

async function expectFeatureReadinessWorkflow(page: Page) {
  await expectSectionHeading(page, "Configuration boundary");
  await expect(page.getByRole("heading", { name: "Speech-to-text provider" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Transcript structuring provider" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Microsoft readiness" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Billing readiness" })).toBeVisible();
  await expect(page.getByText("Demo mode").first()).toBeVisible();
  await expect(page.locator("body")).not.toContainText("playwright-local-smoke-test-secret");
  await expect(page.locator("body")).not.toContainText(/sk-[a-z0-9_-]+/i);
}

async function expectVoiceNoteDetailWorkflow(page: Page) {
  await expectSectionHeading(page, "Transcript status");
  await expectSectionHeading(page, "Audio retention");
  await expectSectionHeading(page, "Suggested update from transcript");
  await expectSectionHeading(page, "Review boundaries");
  await expect(page.getByText(/Raw audio is not retained by default/)).toBeVisible();
  await expect(page.getByText("Provider: Mock")).toBeVisible();
}

test.describe("signed-in mobile V1 smoke", () => {
  for (const route of reviewCriticalRoutes) {
    test(`loads ${route.path}`, async ({ page }) => {
      await expectSmokeRoute(page, route);
    });
  }

  for (const route of deterministicDeepRoutes) {
    test(`loads seeded deep route ${route.path}`, async ({ page }) => {
      await expectSmokeRoute(page, route);
    });
  }
});
