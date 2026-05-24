// @ts-check
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { prisma } from "@/server/db/prisma";
import { getVoiceProviderReadiness } from "@/server/services/voice-provider-readiness";
import { transcribeTenantVoiceNote } from "@/server/services/voice-transcription";
import {
  createTenantVoiceNote,
  updateTenantVoiceNoteReview,
} from "@/server/services/voice-notes";
import { structureTenantVoiceNoteIntoAIProposal } from "@/server/services/voice-proposals";
import { createTenantPerson } from "@/server/services/people";
import { getDefaultTenantContextForUser } from "@/server/services/tenancy";
import {
  assertCalibrationDatabaseTarget,
  assertExpectedKeywordCoverage,
  getNoAudioMode,
  minimumExpectedKeywordHits,
  resolveScenarioAudioPath,
} from "./voice-calibration-safety";

type Scenario = {
  companyId?: string;
  expectedKeywords?: string[];
  id: string;
  meetingId?: string;
  minimumExpectedKeywordHits?: number;
  noteId?: string;
  personId?: string;
  shouldUseAudio?: boolean;
  title: string;
  transcript: string;
};

type BusinessCounts = Awaited<ReturnType<typeof businessCounts>>;

const scenarios: Scenario[] = [
  {
    companyId: "demo-company-nordic-industrials",
    expectedKeywords: ["Anna", "governance", "Michael"],
    id: "vw-01",
    personId: "demo-person-anna",
    shouldUseAudio: true,
    title: "Anna governance follow-up",
    transcript:
      "I just met Anna from Nordic Industrials. She took ownership for their PLM transformation and is struggling with governance between engineering and IT. I should follow up in two weeks and maybe connect her with Michael, who has Signavio process governance experience. The budget comment is sensitive and should not be used in outreach.",
  },
  {
    companyId: "demo-company-vestas-energy",
    expectedKeywords: ["Peter", "MBSE", "agenda"],
    id: "vw-02",
    meetingId: "demo-meeting-mbse-readiness",
    noteId: "demo-note-meeting-mbse",
    personId: "demo-person-peter",
    shouldUseAudio: true,
    title: "Peter MBSE meeting recap",
    transcript:
      "Meeting recap with Peter Hansen from Vestas and Laura from our team. Peter needs practical MBSE training examples, not theory. I promised to send a concise three day agenda outline next week. Thomas has delivered SE certification preparation before and may be a useful reference.",
  },
  {
    companyId: "demo-company-helio-grid",
    id: "vw-03",
    personId: "demo-person-sofia",
    title: "Sofia grid modernization need",
    transcript:
      "Sofia at HelioGrid is reviewing grid modernization governance. She needs examples of portfolio ownership and technical decision rights. This sounds connected to Thomas's architecture capability, but I am not sure whether Sofia wants an introduction yet.",
  },
  {
    companyId: "demo-company-harbor-logistics",
    id: "vw-04",
    personId: "demo-person-raj",
    title: "Raj quiet-account attention",
    transcript:
      "Raj at Harbor Logistics has been quiet for a while after the route optimization workshop. I should check in next month with a useful benchmark, not a sales message. There is no concrete task beyond remembering the relationship attention reason.",
  },
  {
    expectedKeywords: ["Alex", "clarify"],
    id: "vw-05",
    shouldUseAudio: true,
    title: "Ambiguous Alex mention",
    transcript:
      "Alex Morgan asked for a quick follow-up on the operating model deck, but I am not sure which Alex Morgan this was. Leave it for clarification before linking it to a person record.",
  },
  {
    companyId: "demo-company-civic-digital",
    id: "vw-06",
    personId: "demo-person-emma",
    title: "Emma sensitive personal context",
    transcript:
      "Emma mentioned a family health issue before the Civic Digital steering meeting. This is personal and should not be used in outreach. Separately, she still needs the procurement risk summary by Friday.",
  },
  {
    companyId: "demo-company-northstar-advisory",
    id: "vw-07",
    personId: "demo-person-nadia",
    title: "Nadia Azure migration capability",
    transcript:
      "Nadia has a strong Azure migration story from a regulated advisory client. Capture that as a capability for future enterprise cloud conversations, but do not turn it into an introduction suggestion yet.",
  },
  {
    companyId: "demo-company-riverlane-health",
    id: "vw-08",
    personId: "demo-person-oliver",
    title: "Manual LinkedIn context",
    transcript:
      "I manually copied a public LinkedIn post from Oliver about hospital data governance. Treat it as user-provided LinkedIn context only. It suggests he may care about audit-ready export controls, but do not assume anything beyond the pasted text.",
  },
  {
    companyId: "demo-company-riverlane-health",
    expectedKeywords: ["Oliver", "Friday", "export"],
    id: "vw-09",
    personId: "demo-person-oliver",
    shouldUseAudio: true,
    title: "Oliver export commitment",
    transcript:
      "I promised Oliver that I would send the export and archive runbook by Friday. Make this a reviewable commitment or task suggestion and keep the source linked to the voice note.",
  },
  {
    companyId: "demo-company-nordic-industrials",
    id: "vw-10",
    meetingId: "demo-meeting-plm-governance",
    personId: "demo-person-anna",
    title: "Anna next-meeting prep",
    transcript:
      "Before the next meeting with Anna, remember to ask who owns decisions between engineering and IT and whether Michael's Signavio governance example would be welcome. This is preparation context, not an automatic task.",
  },
  {
    companyId: "demo-company-blueforge-software",
    id: "vw-11",
    personId: "demo-person-thomas",
    title: "Thomas capability and conflict caveat",
    transcript:
      "Thomas has practical SE certification preparation material that could help Peter, but check whether there is any conflict before suggesting an introduction. The safe action is to create a review-only capability note and maybe a clarification item.",
  },
  {
    id: "vw-12",
    title: "Low-information reminder",
    transcript:
      "Quick reminder to follow up with someone about that thing after the next workshop. I cannot remember the person, company, or topic, so this should stay as needs clarification or no-op.",
  },
];

function getArg(name: string) {
  const index = process.argv.indexOf(name);

  if (index === -1) {
    return null;
  }

  return process.argv[index + 1] ?? null;
}

function loadLocalEnv() {
  const envPath = resolve(process.cwd(), ".env.local");

  if (existsSync(envPath) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(envPath);
  }
}

async function businessCounts(tenantId: string) {
  return {
    capabilities: await prisma.capability.count({ where: { tenantId } }),
    commitments: await prisma.commitment.count({ where: { tenantId } }),
    companies: await prisma.company.count({ where: { tenantId } }),
    introductions: await prisma.introductionSuggestion.count({
      where: { tenantId },
    }),
    meetings: await prisma.meeting.count({ where: { tenantId } }),
    needs: await prisma.need.count({ where: { tenantId } }),
    people: await prisma.person.count({ where: { tenantId } }),
    tasks: await prisma.task.count({ where: { tenantId } }),
    voiceMentions: await prisma.voiceMention.count({ where: { tenantId } }),
  };
}

function diffBusinessCounts(before: BusinessCounts, after: BusinessCounts) {
  return Object.fromEntries(
    Object.keys(before).map((key) => [
      key,
      after[key as keyof BusinessCounts] - before[key as keyof BusinessCounts],
    ]),
  );
}

function assertNoBusinessMutation(delta: Record<string, number>) {
  const changed = Object.entries(delta).filter(([, value]) => value !== 0);

  if (changed.length > 0) {
    throw new Error(
      `Calibration unexpectedly mutated business records: ${JSON.stringify(delta)}`,
    );
  }
}

async function ensureCalibrationAmbiguityData(input: {
  tenantId: string;
  userId: string;
  roleKey: "OWNER" | "ADMIN" | "MEMBER" | "VIEWER";
  tenantName: string;
}) {
  const existing = await prisma.person.count({
    where: {
      archivedAt: null,
      displayName: "Alex Morgan",
      tenantId: input.tenantId,
    },
  });

  for (let index = existing; index < 2; index += 1) {
    await createTenantPerson(input, {
      displayName: "Alex Morgan",
      email: `alex.task8.${index + 1}@example.com`,
      jobTitle: index === 0 ? "Operating Model Lead" : "Transformation Sponsor",
    });
  }
}

async function createVoiceNoteForScenario(input: {
  audioDir: string | null;
  context: {
    tenantId: string;
    tenantName: string;
    roleKey: "OWNER" | "ADMIN" | "MEMBER" | "VIEWER";
    userId: string;
  };
  noAudioMode: boolean;
  scenario: Scenario;
}) {
  const audioPath = resolveScenarioAudioPath({
    audioDir: input.audioDir,
    noAudioMode: input.noAudioMode,
    scenarioId: input.scenario.id,
    shouldUseAudio: input.scenario.shouldUseAudio,
  });

  if (input.scenario.shouldUseAudio && audioPath) {
    const audioBytes = readFileSync(audioPath);
    const audio = new File([audioBytes], `${input.scenario.id}.wav`, {
      type: "audio/wav",
    });
    const voiceNote = await transcribeTenantVoiceNote(input.context, {
      audio,
      audioDurationSeconds: 20,
      companyId: input.scenario.companyId ?? null,
      meetingId: input.scenario.meetingId ?? null,
      noteId: input.scenario.noteId ?? null,
      personId: input.scenario.personId ?? null,
    });
    const transcript = voiceNote.transcriptText ?? "";
    const keywordCoverage = assertExpectedKeywordCoverage({
      expectedKeywords: input.scenario.expectedKeywords,
      minimumExpectedKeywordHits: input.scenario.minimumExpectedKeywordHits,
      scenarioId: input.scenario.id,
      title: input.scenario.title,
      transcript,
    });
    const reviewed = await updateTenantVoiceNoteReview(
      input.context,
      voiceNote.id,
      {
        editedTranscriptText: input.scenario.transcript,
        title: input.scenario.title,
      },
    );

    return {
      keywordHits: keywordCoverage.keywordHits,
      speechToTextExpectedKeywordHits: keywordCoverage.requiredHits,
      speechToTextMatchedKeywords: keywordCoverage.matchedKeywords,
      speechToTextRan: true,
      speechToTextSkippedReason: null,
      speechToTextTranscriptLength: transcript.length,
      voiceNote: reviewed,
    };
  }

  const voiceNote = await createTenantVoiceNote(input.context, {
    audioDurationSeconds: 20,
    audioMimeType: "audio/wav",
    audioRetentionStatus: "NOT_STORED",
    audioSizeBytes: 0,
    companyId: input.scenario.companyId ?? null,
    editedTranscriptText: input.scenario.transcript,
    meetingId: input.scenario.meetingId ?? null,
    noteId: input.scenario.noteId ?? null,
    personId: input.scenario.personId ?? null,
    status: "REVIEWED",
    title: input.scenario.title,
    transcriptText: input.scenario.transcript,
  });

  return {
    keywordHits: null,
    speechToTextExpectedKeywordHits: input.scenario.expectedKeywords
      ? minimumExpectedKeywordHits(
          input.scenario.expectedKeywords,
          input.scenario.minimumExpectedKeywordHits,
        )
      : null,
    speechToTextMatchedKeywords: [],
    speechToTextRan: false,
    speechToTextSkippedReason:
      input.scenario.shouldUseAudio && input.noAudioMode
        ? "NO_AUDIO_MODE"
        : null,
    speechToTextTranscriptLength: null,
    voiceNote,
  };
}

async function main() {
  loadLocalEnv();

  const audioDir = getArg("--audio-dir");
  const noAudioMode = getNoAudioMode();
  const databaseTarget = assertCalibrationDatabaseTarget(
    process.env.DATABASE_URL,
    process.env.PABAL_ALLOW_NON_DISPOSABLE_CALIBRATION,
  );
  const outputPath = getArg("--output");
  const readiness = getVoiceProviderReadiness();

  if (!noAudioMode && !readiness.speechToText.available) {
    throw new Error(
      `Speech-to-text provider unavailable: ${readiness.speechToText.status}`,
    );
  }

  if (!readiness.transcriptStructuring.available) {
    throw new Error(
      `Transcript structuring provider unavailable: ${readiness.transcriptStructuring.status}`,
    );
  }

  const user = await prisma.user.findUniqueOrThrow({
    where: { email: "demo@pobal.local" },
  });
  const context = await getDefaultTenantContextForUser(user.id);

  if (!context) {
    throw new Error("Demo user has no tenant context.");
  }

  await ensureCalibrationAmbiguityData(context);

  const baseline = await businessCounts(context.tenantId);
  const scenarioResults = [];
  const allVoiceAndProposalIds: string[] = [];

  for (const scenario of scenarios) {
    const before = await businessCounts(context.tenantId);
    const voiceNoteResult = await createVoiceNoteForScenario({
      audioDir,
      context,
      noAudioMode,
      scenario,
    });
    const structured = await structureTenantVoiceNoteIntoAIProposal(
      context,
      voiceNoteResult.voiceNote.id,
    );
    const items = await prisma.aIProposalItem.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        actionType: true,
        confidence: true,
        proposedPatch: true,
        status: true,
        targetEntityId: true,
        targetEntityType: true,
      },
      where: {
        aiProposalId: structured.proposal.id,
        tenantId: context.tenantId,
      },
    });
    const after = await businessCounts(context.tenantId);
    const delta = diffBusinessCounts(before, after);

    assertNoBusinessMutation(delta);

    allVoiceAndProposalIds.push(
      voiceNoteResult.voiceNote.id,
      structured.proposal.id,
    );

    scenarioResults.push({
      actionTypes: [...new Set(items.map((item) => item.actionType))],
      businessRecordDelta: delta,
      itemCount: items.length,
      needsClarificationCount: items.filter(
        (item) => item.status === "NEEDS_CLARIFICATION",
      ).length,
      proposalId: structured.proposal.id,
      proposalStatus: structured.proposal.status,
      reviewOnlyPatchCount: items.filter((item) => {
        const patch = item.proposedPatch as { reviewOnly?: unknown };

        return patch.reviewOnly === true;
      }).length,
      reusedExistingProposal: structured.reusedExistingProposal,
      scenarioId: scenario.id,
      speechToTextExpectedKeywordHits:
        voiceNoteResult.speechToTextExpectedKeywordHits,
      speechToTextKeywordHits: voiceNoteResult.keywordHits,
      speechToTextMatchedKeywords: voiceNoteResult.speechToTextMatchedKeywords,
      speechToTextRan: voiceNoteResult.speechToTextRan,
      speechToTextSkippedReason: voiceNoteResult.speechToTextSkippedReason,
      speechToTextTranscriptLength:
        voiceNoteResult.speechToTextTranscriptLength,
      statuses: [...new Set(items.map((item) => item.status))],
      targetResolvedCount: items.filter((item) => item.targetEntityId !== null)
        .length,
      title: scenario.title,
      voiceNoteId: voiceNoteResult.voiceNote.id,
    });
  }

  const afterAll = await businessCounts(context.tenantId);
  const allAuditLogs = await prisma.auditLog.findMany({
    select: { action: true, entityId: true, metadata: true },
    where: {
      entityId: {
        in: allVoiceAndProposalIds,
      },
      tenantId: context.tenantId,
    },
  });
  const auditMetadata = JSON.stringify(allAuditLogs.map((log) => log.metadata));
  const forbiddenAuditMarkers = [
    "proposedPatch",
    "provider payload",
    "raw AI",
    "Authorization",
    "OPENAI_API_KEY",
    ...scenarios.map((scenario) => scenario.transcript),
  ];
  const leakedMarkers = forbiddenAuditMarkers.filter((marker) =>
    auditMetadata.includes(marker),
  );

  if (leakedMarkers.length > 0) {
    throw new Error(
      `Calibration audit metadata leaked forbidden markers: ${leakedMarkers
        .slice(0, 3)
        .join(", ")}`,
    );
  }

  const output = {
    audioMode: noAudioMode ? "no-audio" : "audio-fixtures-required",
    audioDirUsed: audioDir,
    auditLogActions: [...new Set(allAuditLogs.map((log) => log.action))],
    auditLogCount: allAuditLogs.length,
    auditMetadataSafe: true,
    baseline,
    calibrationDatabaseTarget: {
      databaseName: databaseTarget.databaseName,
      host: databaseTarget.host,
      isDisposableDatabaseName: databaseTarget.isDisposableDatabaseName,
      isExplicitlyConfirmed: databaseTarget.isExplicitlyConfirmed,
      isLocalHost: databaseTarget.isLocalHost,
      protocol: databaseTarget.protocol,
    },
    finalBusinessDelta: diffBusinessCounts(baseline, afterAll),
    providerReadiness: {
      speechToText: readiness.speechToText.status,
      speechToTextProvider: readiness.speechToText.providerLabel,
      transcriptStructuring: readiness.transcriptStructuring.status,
      transcriptStructuringProvider:
        readiness.transcriptStructuring.providerLabel,
    },
    scenarioCount: scenarios.length,
    scenarios: scenarioResults,
    speechToTextScenarioCount: scenarioResults.filter(
      (result) => result.speechToTextRan,
    ).length,
    transcriptStructuringScenarioCount: scenarioResults.length,
  };
  const json = `${JSON.stringify(output, null, 2)}\n`;

  if (outputPath) {
    mkdirSync(dirname(resolve(outputPath)), { recursive: true });
    writeFileSync(outputPath, json);
  } else {
    process.stdout.write(json);
  }

  await prisma.$disconnect();
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main().catch(async (error) => {
    await prisma.$disconnect();
    console.error(error);
    process.exitCode = 1;
  });
}
