// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const root = process.cwd();

function readRepoFile(path: string) {
  return readFileSync(join(root, path), "utf8");
}

describe("managed production runtime assets", () => {
  it("keeps the production start path on next start instead of next dev", () => {
    const startScriptPath = "scripts/runtime/start-production.ps1";
    const startScript = readRepoFile(startScriptPath);
    const commonScript = readRepoFile("scripts/runtime/common.ps1");

    expect(existsSync(join(root, startScriptPath))).toBe(true);
    expect(startScript).toContain('"pnpm", "start"');
    expect(startScript).toContain("HOSTNAME");
    expect(startScript).toContain("PORT");
    expect(startScript).toContain("3002");
    expect(commonScript).toContain("NODE_ENV");
    expect(commonScript).toContain("production");
    expect(startScript).not.toContain("next dev");
  });

  it("requires stable runtime secrets without generating them", () => {
    const commonScript = readRepoFile("scripts/runtime/common.ps1");
    const prepareScript = readRepoFile("scripts/runtime/prepare-production.ps1");
    const runtimeGuide = readRepoFile(
      "docs/development/managed-production-runtime.md",
    );

    expect(commonScript).toContain("AUTH_SECRET is required");
    expect(prepareScript).toContain("RequireAuthSecret");
    expect(runtimeGuide).toContain("AUTH_SECRET");
    expect(runtimeGuide).toContain("stable random value");
    expect(runtimeGuide).not.toMatch(/auth secret/i);
  });

  it("installs build-time dependencies during production preparation", () => {
    const prepareScript = readRepoFile("scripts/runtime/prepare-production.ps1");
    const runtimeGuide = readRepoFile(
      "docs/development/managed-production-runtime.md",
    );

    expect(prepareScript).toContain('"install", "--frozen-lockfile", "--prod=false"');
    expect(runtimeGuide).toContain("corepack pnpm install --frozen-lockfile --prod=false");
    expect(runtimeGuide).toContain("build-time dependencies");
  });

  it("documents and configures NSSM restart and log handling", () => {
    const installScript = readRepoFile("scripts/runtime/install-nssm-service.ps1");
    const runtimeGuide = readRepoFile(
      "docs/development/managed-production-runtime.md",
    );

    expect(installScript).toContain("AppStdout");
    expect(installScript).toContain("AppStderr");
    expect(installScript).toContain("AppExit");
    expect(installScript).toContain("Restart");
    expect(installScript).toContain("SERVICE_AUTO_START");
    expect(installScript).toContain("start-production.ps1");
    expect(runtimeGuide).toContain("%LOCALAPPDATA%\\Pobal\\logs");
    expect(runtimeGuide).toContain("nssm restart PobalProduction");
  });

  it("documents the local port and domain health path", () => {
    const healthScript = readRepoFile("scripts/runtime/check-production-health.ps1");
    const runtimeGuide = readRepoFile(
      "docs/development/managed-production-runtime.md",
    );
    const deploymentGuide = readRepoFile("docs/deployment.md");
    const readme = readRepoFile("README.md");

    for (const content of [healthScript, runtimeGuide, deploymentGuide, readme]) {
      expect(content).toContain("3002");
    }

    expect(healthScript).toContain("pabal.creabooboard.win");
    expect(runtimeGuide).toContain("pabal.creabooboard.win");
    expect(runtimeGuide).toContain("/api/health");
    expect(runtimeGuide).toContain("/api/ready");
    expect(runtimeGuide).toContain("/sign-in");
    expect(runtimeGuide).toContain("/today");
  });

  it("keeps the single-user release runbook linked and operationally complete", () => {
    const runbookPath = "docs/operations/single-user-release-runbook.md";
    const runbook = readRepoFile(runbookPath);
    const runtimeGuide = readRepoFile(
      "docs/development/managed-production-runtime.md",
    );
    const deploymentGuide = readRepoFile("docs/deployment.md");
    const readme = readRepoFile("README.md");

    expect(existsSync(join(root, runbookPath))).toBe(true);

    for (const content of [runtimeGuide, deploymentGuide, readme]) {
      expect(content).toContain(runbookPath);
    }

    for (const expected of [
      "git pull --ff-only origin main",
      "prepare-production.ps1",
      "nssm restart PobalProduction",
      "check-production-health.ps1",
      "Get-NetTCPConnection -LocalPort 3002",
      "git switch --detach <known-good-sha>",
      "Stale Session Recovery",
    ]) {
      expect(runbook).toContain(expected);
    }

    expect(runbook).toContain("Do not paste secret values");
    expect(runbook).toContain("Do not rotate `AUTH_SECRET`");
    expect(runbook).toContain("Rollback does not undo deployed migrations");
  });
});
