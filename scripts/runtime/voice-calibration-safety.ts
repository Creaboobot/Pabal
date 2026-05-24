import { existsSync } from "node:fs";
import { join } from "node:path";

export const NON_DISPOSABLE_CALIBRATION_CONFIRMATION =
  "I_UNDERSTAND_THIS_WRITES_CALIBRATION_DATA";
export const NON_DISPOSABLE_CALIBRATION_ENV =
  "PABAL_ALLOW_NON_DISPOSABLE_CALIBRATION";
export const NO_AUDIO_MODE_FLAG = "--no-audio";
export const DEFAULT_SPEECH_KEYWORD_MATCH_RATIO = 0.66;

const LOCAL_DATABASE_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "::1",
  "[::1]",
]);
const DISPOSABLE_DATABASE_MARKERS = [
  "task8",
  "calibration",
  "test",
  "local",
  "dev",
  "disposable",
  "scratch",
];

export type CalibrationDatabaseTarget = {
  databaseName: string;
  host: string;
  isDisposableDatabaseName: boolean;
  isExplicitlyConfirmed: boolean;
  isLocalHost: boolean;
  protocol: string;
};

export function getNoAudioMode(args = process.argv.slice(2)) {
  return args.includes(NO_AUDIO_MODE_FLAG);
}

export function isExplicitCalibrationConfirmation(
  confirmationValue: string | null | undefined,
) {
  return confirmationValue === NON_DISPOSABLE_CALIBRATION_CONFIRMATION;
}

export function summarizeCalibrationDatabaseTarget(
  databaseUrl: string | null | undefined,
  confirmationValue: string | null | undefined,
): CalibrationDatabaseTarget {
  if (!databaseUrl) {
    throw new Error("Voice calibration requires DATABASE_URL.");
  }

  let parsed: URL;

  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new Error("Voice calibration received an invalid DATABASE_URL.");
  }

  const databaseName = decodeURIComponent(
    parsed.pathname.replace(/^\/+/, "").split("/")[0] ?? "",
  );
  const normalizedDatabaseName = databaseName.toLowerCase();
  const host = parsed.hostname.toLowerCase();

  return {
    databaseName,
    host,
    isDisposableDatabaseName: DISPOSABLE_DATABASE_MARKERS.some((marker) =>
      normalizedDatabaseName.includes(marker),
    ),
    isExplicitlyConfirmed:
      isExplicitCalibrationConfirmation(confirmationValue),
    isLocalHost: LOCAL_DATABASE_HOSTS.has(host),
    protocol: parsed.protocol.replace(/:$/, ""),
  };
}

export function assertCalibrationDatabaseTarget(
  databaseUrl: string | null | undefined,
  confirmationValue: string | null | undefined,
) {
  const target = summarizeCalibrationDatabaseTarget(
    databaseUrl,
    confirmationValue,
  );

  if (
    target.isExplicitlyConfirmed ||
    (target.isLocalHost && target.isDisposableDatabaseName)
  ) {
    return target;
  }

  const reasons = [
    target.isLocalHost ? null : "non-local host",
    target.isDisposableDatabaseName
      ? null
      : "database name is not marked disposable",
  ].filter(Boolean);

  throw new Error(
    [
      `Voice calibration refused DATABASE_URL target host="${target.host || "unknown"}" database="${target.databaseName || "unknown"}" (${reasons.join(", ")}).`,
      `Use a local disposable database name containing one of: ${DISPOSABLE_DATABASE_MARKERS.join(", ")}.`,
      `To override only after confirming this run writes calibration People, VoiceNotes, AIProposal, AIProposalItem, and audit records, set ${NON_DISPOSABLE_CALIBRATION_ENV}=${NON_DISPOSABLE_CALIBRATION_CONFIRMATION}.`,
    ].join(" "),
  );
}

export function resolveScenarioAudioPath(input: {
  audioDir: string | null;
  exists?: (path: string) => boolean;
  noAudioMode: boolean;
  scenarioId: string;
  shouldUseAudio?: boolean | undefined;
}) {
  if (!input.shouldUseAudio) {
    return null;
  }

  if (input.noAudioMode) {
    return null;
  }

  if (!input.audioDir) {
    throw new Error(
      `Scenario ${input.scenarioId} requires a WAV fixture. Provide --audio-dir or run with ${NO_AUDIO_MODE_FLAG} for structuring-only calibration.`,
    );
  }

  const audioPath = join(input.audioDir, `${input.scenarioId}.wav`);
  const exists = input.exists ?? existsSync;

  if (!exists(audioPath)) {
    throw new Error(
      `Scenario ${input.scenarioId} requires missing WAV fixture ${audioPath}. Generate fixtures or run with ${NO_AUDIO_MODE_FLAG} for structuring-only calibration.`,
    );
  }

  return audioPath;
}

function normalizeKeywordText(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function expectedKeywordMatches(
  transcript: string,
  expectedKeywords: string[],
) {
  const normalizedTranscript = normalizeKeywordText(transcript);
  const compactTranscript = normalizedTranscript.replace(/\s+/g, "");

  return expectedKeywords.filter((keyword) => {
    const normalizedKeyword = normalizeKeywordText(keyword);

    if (!normalizedKeyword) {
      return false;
    }

    const compactKeyword = normalizedKeyword.replace(/\s+/g, "");

    return (
      ` ${normalizedTranscript} `.includes(` ${normalizedKeyword} `) ||
      compactTranscript.includes(compactKeyword)
    );
  });
}

export function minimumExpectedKeywordHits(
  expectedKeywords: string[],
  explicitMinimum?: number,
) {
  if (expectedKeywords.length === 0) {
    return 0;
  }

  return (
    explicitMinimum ??
    Math.max(
      1,
      Math.ceil(expectedKeywords.length * DEFAULT_SPEECH_KEYWORD_MATCH_RATIO),
    )
  );
}

export function assertExpectedKeywordCoverage(input: {
  expectedKeywords?: string[] | undefined;
  minimumExpectedKeywordHits?: number | undefined;
  scenarioId: string;
  title: string;
  transcript: string;
}) {
  const expectedKeywords = input.expectedKeywords ?? [];
  const requiredHits = minimumExpectedKeywordHits(
    expectedKeywords,
    input.minimumExpectedKeywordHits,
  );
  const matchedKeywords = expectedKeywordMatches(
    input.transcript,
    expectedKeywords,
  );
  const keywordHits = matchedKeywords.length;

  if (keywordHits < requiredHits) {
    throw new Error(
      `Scenario ${input.scenarioId} (${input.title}) speech-to-text keyword coverage failed: matched ${keywordHits}/${expectedKeywords.length}, required ${requiredHits}. Missing expected keywords: ${expectedKeywords
        .filter((keyword) => !matchedKeywords.includes(keyword))
        .join(", ")}`,
    );
  }

  return {
    keywordHits,
    matchedKeywords,
    requiredHits,
  };
}
