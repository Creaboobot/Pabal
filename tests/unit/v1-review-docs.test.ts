// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const root = process.cwd();

function readRepoFile(path: string) {
  return readFileSync(join(root, path), "utf8");
}

describe("V1 review documentation readiness", () => {
  it("includes a walkthrough for the main review flows and boundaries", () => {
    const walkthroughPath = "docs/review/v1-review-walkthrough.md";

    expect(existsSync(join(root, walkthroughPath))).toBe(true);

    const walkthrough = readRepoFile(walkthroughPath);

    for (const route of [
      "/today",
      "/search",
      "/people",
      "/meetings",
      "/notes",
      "/tasks",
      "/commitments",
      "/opportunities",
      "/proposals",
      "/voice-notes",
      "/settings/governance",
      "/settings/privacy",
      "/settings/archive",
    ]) {
      expect(walkthrough).toContain(route);
    }

    expect(walkthrough).toMatch(/No semantic search, pgvector,\s*embeddings/i);
    expect(walkthrough).toMatch(/no proposal application engine/i);
    expect(walkthrough).toMatch(/no live Microsoft Graph sync/i);
    expect(walkthrough).toMatch(/no live LinkedIn integration/i);
    expect(walkthrough).toMatch(/no live Stripe checkout/i);
    expect(walkthrough).toMatch(/no.*permanent deletion/i);
  });

  it("documents the current simplified V1 workflow", () => {
    const walkthrough = readRepoFile("docs/review/v1-review-walkthrough.md");
    const localDevelopment = readRepoFile(
      "docs/development/local-development.md",
    );
    const testing = readRepoFile("docs/testing.md");

    expect(walkthrough).toContain(
      "Capture source memory -> review Suggested updates -> act through Tasks, Meetings, and Relationship attention",
    );
    expect(walkthrough).toContain("unified action attention");
    expect(walkthrough).toContain("the commitment ledger remaining reachable");
    expect(localDevelopment).toContain("## Suggested Update Review");
    expect(localDevelopment).toContain(
      "Create suggested update` action on VoiceNote detail",
    );
    expect(localDevelopment).toContain("Suggested updates at `/proposals`");
    expect(testing).toContain("Tasks as the unified action area");
    expect(testing).toContain("Suggested updates at `/proposals`");

    for (const staleCopy of [
      "Task attention",
      "Commitment reminders",
      "Commitment context",
      "Create proposal from transcript",
      "## Proposal Review",
      "The Today screen shows commitment sections",
    ]) {
      expect(walkthrough).not.toContain(staleCopy);
      expect(localDevelopment).not.toContain(staleCopy);
      expect(testing).not.toContain(staleCopy);
    }
  });

  it("keeps README search copy framed as structured keyword search only", () => {
    const readme = readRepoFile("README.md");

    expect(readme).toMatch(/Search is structured keyword search only/i);
    expect(readme).toMatch(/does not use semantic\s*ranking, pgvector, embeddings/i);
    expect(readme).not.toMatch(/PostgreSQL \+ pgvector/);
    expect(readme).not.toMatch(/semantic search is implemented/i);
  });

  it("documents local review seeding without provider calls", () => {
    const localDevelopment = readRepoFile("docs/development/local-development.md");

    expect(localDevelopment).toContain("SEED_DEMO_DATA=true");
    expect(localDevelopment).toMatch(/deterministic V1 review workspace/i);
    expect(localDevelopment).toMatch(/does not call AI, transcription, Microsoft, LinkedIn, billing/i);
  });

  it("records the voice workflow calibration matrix and safety findings", () => {
    const calibration = readRepoFile("docs/review/voice-workflow-calibration.md");

    for (let index = 1; index <= 12; index += 1) {
      expect(calibration).toContain(`vw-${String(index).padStart(2, "0")}`);
    }

    expect(calibration).toMatch(/12 transcript-structuring scenarios completed/i);
    expect(calibration).toMatch(/4 synthetic WAV speech-to-text spot checks/i);
    expect(calibration).toMatch(/NEEDS_CLARIFICATION/);
    expect(calibration).toMatch(/0 Tasks, Meetings, People, Companies, Needs/i);
    expect(calibration).toMatch(/Audit metadata did not include transcript text/i);
    expect(calibration).toMatch(/refuses non-local or non-disposable/i);
    expect(calibration).toContain("PABAL_ALLOW_NON_DISPOSABLE_CALIBRATION");
    expect(calibration).toContain("--no-audio");
    expect(calibration).toMatch(/expected-keyword coverage/i);
  });

  it("records the single-user core regression pass evidence", () => {
    const ciWorkflow = readRepoFile(".github/workflows/ci.yml");
    const releaseReadiness = readRepoFile("docs/review/v1-release-readiness.md");
    const walkthrough = readRepoFile("docs/review/v1-review-walkthrough.md");
    const localDevelopment = readRepoFile("docs/development/local-development.md");
    const regression = readRepoFile(
      "docs/review/single-user-core-regression-task-12.md",
    );

    expect(releaseReadiness).toContain(
      "single-user-core-regression-task-12.md",
    );
    expect(regression).toContain(
      "Capture source memory -> review Suggested updates -> act through Tasks, Meetings, and Relationship attention",
    );
    expect(regression).toMatch(/corepack pnpm check` passed/i);
    expect(regression).toMatch(/382 unit\/integration tests/i);
    expect(regression).toContain("pabal_task12_regression_0525");
    expect(regression).toContain("pabal_task12_e2e_retry_0525");
    expect(regression).toMatch(/corepack pnpm test:e2e` passed with 30 mobile Playwright tests/i);
    expect(regression).toMatch(/next start` on `127\.0\.0\.1:3122`/i);
    expect(regression).toMatch(/No blocking core workflow regression was found/i);
    expect(regression).toContain("LinkedIn automation");
    expect(regression).toMatch(/No scraping, browser/i);
    expect(regression).toMatch(/Suggested updates remain review-only/i);
    expect(regression).toMatch(/latest PR CI/i);
    expect(regression).toMatch(/Docker and Compose steps/i);

    expect(ciWorkflow).toContain(
      "pnpm exec next dev --hostname 127.0.0.1 --port 3100",
    );
    expect(ciWorkflow).toContain('PLAYWRIGHT_SKIP_WEB_SERVER: "true"');
    expect(ciWorkflow).toContain("Upload Playwright diagnostics");
    expect(walkthrough).toMatch(/development-auth smoke server/i);
    expect(localDevelopment).toMatch(/development-auth smoke server/i);
    expect(ciWorkflow).not.toContain(
      "rm -rf .next && corepack pnpm exec next dev",
    );
    expect(walkthrough).toMatch(/CI[\s\S]*pnpm exec next dev/i);
    expect(localDevelopment).toMatch(/CI[\s\S]*pnpm exec next dev/i);
  });

  it("records the data safety runbook and rehearsal boundaries", () => {
    const dataSafetyRunbook = readRepoFile(
      "docs/operations/data-safety-runbook.md",
    );
    const dataSafetyEvidence = readRepoFile(
      "docs/review/data-safety-task-13.md",
    );
    const releaseRunbook = readRepoFile(
      "docs/operations/single-user-release-runbook.md",
    );
    const releaseReadiness = readRepoFile(
      "docs/review/v1-release-readiness.md",
    );
    const backupScript = readRepoFile("scripts/runtime/backup-postgres.ps1");

    expect(dataSafetyRunbook).toContain("pg_dump.exe");
    expect(dataSafetyRunbook).toContain("pg_restore.exe");
    expect(dataSafetyRunbook).toContain("PABAL_RESTORE_DATABASE_URL");
    expect(dataSafetyRunbook).toMatch(/disposable\s+restore\s+database/i);
    expect(dataSafetyRunbook).toMatch(/Do not commit `.env.local`/i);
    expect(dataSafetyRunbook).toMatch(/outside the repository/i);
    expect(dataSafetyRunbook).toMatch(/Workspace export requires owner\/admin/i);
    expect(dataSafetyRunbook).toMatch(/Archive is reversible soft deletion/i);
    expect(dataSafetyRunbook).toMatch(/not a product retention policy/i);

    expect(dataSafetyEvidence).toContain("scripts/runtime/backup-postgres.ps1");
    expect(dataSafetyEvidence).toContain("data-safety-runbook.md");
    expect(dataSafetyEvidence).toMatch(/raw audio is not retained by\s+default/i);
    expect(dataSafetyEvidence).toMatch(/retention duration/i);
    expect(releaseRunbook).toContain("data-safety-runbook.md");
    expect(releaseReadiness).toContain("data-safety-task-13.md");

    expect(backupScript).toContain("pg_dump.exe");
    expect(backupScript).toContain("pg_restore.exe");
    expect(backupScript).toContain("psql.exe");
    expect(backupScript).toContain("Restore rehearsal target must be a different disposable database");
    expect(backupScript).not.toContain("Write-Host $sourceUrl");
    expect(backupScript).not.toContain("Write-Host $restoreUrl");
  });

  it("records the final single-user release cutover decision", () => {
    const releaseReadiness = readRepoFile(
      "docs/review/v1-release-readiness.md",
    );
    const cutover = readRepoFile(
      "docs/review/single-user-release-cutover-task-14.md",
    );

    expect(releaseReadiness).toContain(
      "single-user-release-cutover-task-14.md",
    );
    expect(cutover).toContain(
      "Capture source memory -> review Suggested updates -> act through Tasks, Meetings, and Relationship attention",
    );
    expect(cutover).toMatch(/release candidate ready for human testing/i);
    expect(cutover).toContain("87dc98ca10aef5b57f17631e7e606ddae9dee8b1");
    expect(cutover).toContain("Foundation checks job passed");
    expect(cutover).toContain("check-production-health.ps1");
    expect(cutover).toContain("http://pabal.creabooboard.win/api/health");
    expect(cutover).toMatch(/go with operational deferrals/i);
    expect(cutover).toMatch(/does not bypass the review gate/i);
    expect(cutover).toMatch(/managed host is updated to\s+latest `main`/i);
    expect(cutover).toMatch(/No scraping, headless\s+navigation/i);
    expect(cutover).toMatch(/not a product retention\s+policy/i);
  });
});
