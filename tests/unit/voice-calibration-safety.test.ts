// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  NON_DISPOSABLE_CALIBRATION_CONFIRMATION,
  assertCalibrationDatabaseTarget,
  assertExpectedKeywordCoverage,
  expectedKeywordMatches,
  getNoAudioMode,
  resolveScenarioAudioPath,
} from "@/scripts/runtime/voice-calibration-safety";

describe("voice calibration runner safety", () => {
  it("allows local disposable database targets by default", () => {
    const target = assertCalibrationDatabaseTarget(
      "postgresql://postgres:secret@127.0.0.1:55433/pabal_task8?schema=public",
      null,
    );

    expect(target).toMatchObject({
      databaseName: "pabal_task8",
      host: "127.0.0.1",
      isDisposableDatabaseName: true,
      isExplicitlyConfirmed: false,
      isLocalHost: true,
    });
  });

  it("refuses non-disposable targets without leaking credentials", () => {
    let message = "";

    try {
      assertCalibrationDatabaseTarget(
        "postgresql://user:super-secret@db.example.com:5432/pabal_prod",
        undefined,
      );
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(message).toContain("Voice calibration refused DATABASE_URL target");
    expect(message).toContain("non-local host");
    expect(message).toContain("database name is not marked disposable");
    expect(message).not.toContain("super-secret");
  });

  it("requires exact confirmation to use non-disposable targets", () => {
    expect(() =>
      assertCalibrationDatabaseTarget(
        "postgresql://user:secret@db.example.com:5432/pabal_prod",
        "yes",
      ),
    ).toThrow(/refused DATABASE_URL/);

    expect(
      assertCalibrationDatabaseTarget(
        "postgresql://user:secret@db.example.com:5432/pabal_prod",
        NON_DISPOSABLE_CALIBRATION_CONFIRMATION,
      ),
    ).toMatchObject({
      databaseName: "pabal_prod",
      host: "db.example.com",
      isExplicitlyConfirmed: true,
      isLocalHost: false,
    });
  });

  it("requires WAV fixtures for audio scenarios unless no-audio is explicit", () => {
    expect(() =>
      resolveScenarioAudioPath({
        audioDir: null,
        noAudioMode: false,
        scenarioId: "vw-01",
        shouldUseAudio: true,
      }),
    ).toThrow(/requires a WAV fixture/);

    expect(() =>
      resolveScenarioAudioPath({
        audioDir: "C:\\fixtures",
        exists: () => false,
        noAudioMode: false,
        scenarioId: "vw-01",
        shouldUseAudio: true,
      }),
    ).toThrow(/missing WAV fixture/);

    expect(
      resolveScenarioAudioPath({
        audioDir: null,
        noAudioMode: true,
        scenarioId: "vw-01",
        shouldUseAudio: true,
      }),
    ).toBeNull();
  });

  it("resolves fixture paths and no-audio mode from explicit inputs", () => {
    expect(getNoAudioMode(["--no-audio"])).toBe(true);
    expect(getNoAudioMode(["--audio-dir", "C:\\fixtures"])).toBe(false);

    const path = resolveScenarioAudioPath({
      audioDir: "C:\\fixtures",
      exists: (candidate) => candidate.endsWith("vw-09.wav"),
      noAudioMode: false,
      scenarioId: "vw-09",
      shouldUseAudio: true,
    });

    expect(path).toMatch(/vw-09\.wav$/);
    expect(
      resolveScenarioAudioPath({
        audioDir: null,
        noAudioMode: false,
        scenarioId: "vw-03",
        shouldUseAudio: false,
      }),
    ).toBeNull();
  });

  it("asserts speech-to-text expected keyword coverage", () => {
    expect(
      expectedKeywordMatches(
        "Peter discussed M.B.S.E. training and the agenda outline.",
        ["Peter", "MBSE", "agenda"],
      ),
    ).toEqual(["Peter", "MBSE", "agenda"]);

    expect(
      assertExpectedKeywordCoverage({
        expectedKeywords: ["Peter", "MBSE", "agenda"],
        scenarioId: "vw-02",
        title: "Peter MBSE meeting recap",
        transcript: "Peter discussed M.B.S.E. training and the agenda outline.",
      }),
    ).toMatchObject({
      keywordHits: 3,
      requiredHits: 2,
    });

    expect(() =>
      assertExpectedKeywordCoverage({
        expectedKeywords: ["Oliver", "Friday", "export"],
        scenarioId: "vw-09",
        title: "Oliver export commitment",
        transcript: "Oliver asked for a follow-up.",
      }),
    ).toThrow(/keyword coverage failed: matched 1\/3, required 2/);
  });
});
