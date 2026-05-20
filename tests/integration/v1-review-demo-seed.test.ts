// @vitest-environment node
import { beforeEach, expect, it } from "vitest";

import { seedV1ReviewDemoData } from "@/prisma/seed-data/v1-review-demo";
import { prisma } from "@/server/db/prisma";
import {
  describeWithDatabase,
  resetDatabase,
} from "@/tests/integration/helpers/database";

async function demoCounts(tenantId: string) {
  const [
    companies,
    people,
    affiliations,
    meetings,
    meetingParticipants,
    notes,
    tasks,
    commitments,
    needs,
    capabilities,
    introductionSuggestions,
    aiProposals,
    aiProposalItems,
    voiceNotes,
    sourceReferences,
    auditLogs,
  ] = await Promise.all([
    prisma.company.count({ where: { tenantId } }),
    prisma.person.count({ where: { tenantId } }),
    prisma.companyAffiliation.count({ where: { tenantId } }),
    prisma.meeting.count({ where: { tenantId } }),
    prisma.meetingParticipant.count({ where: { tenantId } }),
    prisma.note.count({ where: { tenantId } }),
    prisma.task.count({ where: { tenantId } }),
    prisma.commitment.count({ where: { tenantId } }),
    prisma.need.count({ where: { tenantId } }),
    prisma.capability.count({ where: { tenantId } }),
    prisma.introductionSuggestion.count({ where: { tenantId } }),
    prisma.aIProposal.count({ where: { tenantId } }),
    prisma.aIProposalItem.count({ where: { tenantId } }),
    prisma.voiceNote.count({ where: { tenantId } }),
    prisma.sourceReference.count({ where: { tenantId } }),
    prisma.auditLog.count({ where: { tenantId } }),
  ]);

  return {
    companies,
    people,
    affiliations,
    meetings,
    meetingParticipants,
    notes,
    tasks,
    commitments,
    needs,
    capabilities,
    introductionSuggestions,
    aiProposals,
    aiProposalItems,
    voiceNotes,
    sourceReferences,
    auditLogs,
  };
}

describeWithDatabase("V1 review demo seed data", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("creates a richer deterministic demo workspace idempotently", async () => {
    const first = await seedV1ReviewDemoData(prisma);
    const firstCounts = await demoCounts(first.tenantId);
    const second = await seedV1ReviewDemoData(prisma);
    const secondCounts = await demoCounts(second.tenantId);

    expect(second).toEqual(first);
    expect(secondCounts).toEqual(firstCounts);
    await expect(
      prisma.user.count({ where: { email: "demo@pobal.local" } }),
    ).resolves.toBe(1);
    await expect(
      prisma.tenant.count({ where: { slug: "demo-workspace" } }),
    ).resolves.toBe(1);
    await expect(
      prisma.membership.count({
        where: {
          tenantId: first.tenantId,
          userId: first.userId,
          status: "ACTIVE",
        },
      }),
    ).resolves.toBe(1);
    expect(firstCounts).toMatchObject({
      companies: 8,
      people: 10,
      affiliations: 10,
      meetings: 6,
      meetingParticipants: 10,
      notes: 9,
      tasks: 5,
      commitments: 4,
      needs: 5,
      capabilities: 4,
      introductionSuggestions: 4,
      aiProposals: 4,
      aiProposalItems: 6,
      voiceNotes: 4,
      sourceReferences: 17,
    });
    expect(firstCounts.auditLogs).toBeGreaterThanOrEqual(5);
  });

  it("covers V1 review-specific sources, archives, and voice retention", async () => {
    const { tenantId } = await seedV1ReviewDemoData(prisma);

    await expect(
      prisma.note.count({
        where: { tenantId, sourceType: "TEAMS_COPILOT_PASTE" },
      }),
    ).resolves.toBeGreaterThanOrEqual(1);
    await expect(
      prisma.note.count({
        where: { tenantId, sourceType: "LINKEDIN_USER_PROVIDED" },
      }),
    ).resolves.toBeGreaterThanOrEqual(1);
    await expect(
      prisma.person.count({
        where: { tenantId, linkedinUrl: { not: null } },
      }),
    ).resolves.toBeGreaterThanOrEqual(1);
    await expect(
      prisma.person.count({
        where: { tenantId, salesNavigatorUrl: { not: null } },
      }),
    ).resolves.toBeGreaterThanOrEqual(1);
    await expect(
      prisma.voiceNote.count({
        where: {
          tenantId,
          audioRetentionStatus: "NOT_STORED",
          audioStorageKey: null,
          rawAudioDeletedAt: { not: null },
        },
      }),
    ).resolves.toBeGreaterThanOrEqual(1);

    const archivedCounts = await Promise.all([
      prisma.person.count({ where: { tenantId, archivedAt: { not: null } } }),
      prisma.company.count({ where: { tenantId, archivedAt: { not: null } } }),
      prisma.note.count({ where: { tenantId, archivedAt: { not: null } } }),
      prisma.task.count({ where: { tenantId, archivedAt: { not: null } } }),
      prisma.voiceNote.count({ where: { tenantId, archivedAt: { not: null } } }),
    ]);

    expect(archivedCounts.every((count) => count > 0)).toBe(true);
  });

  it("uses safe synthetic audit metadata without exported content", async () => {
    const { tenantId } = await seedV1ReviewDemoData(prisma);
    const auditLogs = await prisma.auditLog.findMany({
      where: { tenantId },
      select: { metadata: true },
    });
    const serializedMetadata = JSON.stringify(auditLogs.map((log) => log.metadata));

    expect(serializedMetadata).not.toMatch(/sk-|secret|token|cookie|headers/i);
    expect(serializedMetadata).not.toMatch(/Teams\/Copilot paste:/);
    expect(serializedMetadata).not.toMatch(/Sofia wants practical partner/);
    expect(serializedMetadata).not.toMatch(/proposedPatch/i);
  });

  it("reuses existing demo email and workspace slug with non-canonical ids", async () => {
    const user = await prisma.user.create({
      data: {
        id: "legacy-demo-user-id",
        email: "demo@pobal.local",
        name: "Older Demo User",
      },
    });
    const tenant = await prisma.tenant.create({
      data: {
        id: "legacy-demo-tenant-id",
        name: "Older Demo Workspace",
        slug: "demo-workspace",
        defaultForUserId: user.id,
      },
    });

    const seeded = await seedV1ReviewDemoData(prisma);

    expect(seeded).toEqual({
      tenantId: tenant.id,
      userId: user.id,
    });
    await expect(
      prisma.user.count({ where: { email: "demo@pobal.local" } }),
    ).resolves.toBe(1);
    await expect(
      prisma.tenant.count({ where: { slug: "demo-workspace" } }),
    ).resolves.toBe(1);
    await expect(
      prisma.membership.count({
        where: {
          tenantId: tenant.id,
          userId: user.id,
          status: "ACTIVE",
        },
      }),
    ).resolves.toBe(1);

    const deepLinkPerson = await prisma.person.findUniqueOrThrow({
      where: { id: "demo-person-anna" },
      select: {
        tenantId: true,
        createdByUserId: true,
        updatedByUserId: true,
      },
    });

    expect(deepLinkPerson).toEqual({
      tenantId: tenant.id,
      createdByUserId: user.id,
      updatedByUserId: user.id,
    });
  });

  it("fails clearly instead of claiming a demo workspace assigned to another user", async () => {
    await prisma.user.create({
      data: {
        id: "legacy-demo-user-id",
        email: "demo@pobal.local",
        name: "Older Demo User",
      },
    });
    const otherUser = await prisma.user.create({
      data: {
        id: "other-demo-workspace-owner",
        email: "other-demo-workspace-owner@example.com",
        name: "Other Workspace Owner",
      },
    });

    await prisma.tenant.create({
      data: {
        id: "other-owned-demo-workspace",
        name: "Other-Owned Demo Workspace",
        slug: "demo-workspace",
        defaultForUserId: otherUser.id,
      },
    });

    await expect(seedV1ReviewDemoData(prisma)).rejects.toThrow(
      /demo-workspace is already assigned to another user/,
    );

    await expect(
      prisma.tenant.findUniqueOrThrow({
        where: { slug: "demo-workspace" },
        select: { defaultForUserId: true },
      }),
    ).resolves.toEqual({ defaultForUserId: otherUser.id });
  });

  it("repairs older meeting participant rows keyed by tenant, meeting, and person", async () => {
    const { tenantId, userId } = await seedV1ReviewDemoData(prisma);

    await prisma.meetingParticipant.update({
      where: { id: "demo-participant-peter" },
      data: {
        id: "legacy-participant-peter",
        companyId: null,
        nameSnapshot: "Stale Peter",
        emailSnapshot: "stale-peter@example.com",
        participantRole: "UNKNOWN",
        createdByUserId: null,
        updatedByUserId: null,
      },
    });
    await prisma.meetingParticipant.update({
      where: { id: "demo-participant-sofia-grid" },
      data: {
        id: "legacy-participant-sofia-grid",
        companyId: null,
        nameSnapshot: "Stale Sofia",
        emailSnapshot: "stale-sofia@example.com",
        participantRole: "UNKNOWN",
        createdByUserId: null,
        updatedByUserId: null,
      },
    });

    await seedV1ReviewDemoData(prisma);

    await expect(
      prisma.meetingParticipant.findUnique({
        where: { id: "legacy-participant-peter" },
      }),
    ).resolves.toBeNull();
    await expect(
      prisma.meetingParticipant.findUnique({
        where: { id: "legacy-participant-sofia-grid" },
      }),
    ).resolves.toBeNull();
    await expect(
      prisma.meetingParticipant.findUniqueOrThrow({
        where: { id: "demo-participant-peter" },
        select: {
          tenantId: true,
          meetingId: true,
          personId: true,
          companyId: true,
          nameSnapshot: true,
          emailSnapshot: true,
          participantRole: true,
          createdByUserId: true,
          updatedByUserId: true,
        },
      }),
    ).resolves.toEqual({
      tenantId,
      meetingId: "demo-meeting-mbse-readiness",
      personId: "demo-person-peter",
      companyId: "demo-company-vestas-energy",
      nameSnapshot: "Peter Hansen",
      emailSnapshot: "peter.hansen@example.com",
      participantRole: "HOST",
      createdByUserId: userId,
      updatedByUserId: userId,
    });
    await expect(
      prisma.meetingParticipant.findUniqueOrThrow({
        where: { id: "demo-participant-sofia-grid" },
        select: {
          tenantId: true,
          meetingId: true,
          personId: true,
          companyId: true,
          nameSnapshot: true,
          emailSnapshot: true,
          participantRole: true,
          createdByUserId: true,
          updatedByUserId: true,
        },
      }),
    ).resolves.toEqual({
      tenantId,
      meetingId: "demo-meeting-grid-modernization",
      personId: "demo-person-sofia",
      companyId: "demo-company-helio-grid",
      nameSnapshot: "Sofia Marin",
      emailSnapshot: "sofia.marin@example.com",
      participantRole: "HOST",
      createdByUserId: userId,
      updatedByUserId: userId,
    });
    await expect(
      prisma.meetingParticipant.count({
        where: {
          tenantId,
          meetingId: "demo-meeting-mbse-readiness",
          personId: "demo-person-peter",
        },
      }),
    ).resolves.toBe(1);
    await expect(
      prisma.meetingParticipant.count({
        where: {
          tenantId,
          meetingId: "demo-meeting-grid-modernization",
          personId: "demo-person-sofia",
        },
      }),
    ).resolves.toBe(1);
  });

  it("repairs stale deterministic source reference links on reseed", async () => {
    const { tenantId, userId } = await seedV1ReviewDemoData(prisma);
    const staleUser = await prisma.user.create({
      data: {
        email: "stale-source-reference-owner@example.com",
        name: "Stale Source Owner",
      },
    });
    const staleTenant = await prisma.tenant.create({
      data: {
        name: "Stale Source Tenant",
        slug: "stale-source-tenant",
      },
    });

    await prisma.sourceReference.update({
      where: { id: "demo-source-grid-voice-to-proposal" },
      data: {
        tenantId: staleTenant.id,
        sourceEntityType: "NOTE",
        sourceEntityId: "demo-note-privacy-review",
        targetEntityType: "TASK",
        targetEntityId: "demo-task-meeting-prep-emma-nadia",
        label: "stale-link",
        reason: "stale source reference from an older local seed",
        confidence: 0.01,
        createdByUserId: staleUser.id,
      },
    });

    await seedV1ReviewDemoData(prisma);

    await expect(
      prisma.sourceReference.findUniqueOrThrow({
        where: { id: "demo-source-grid-voice-to-proposal" },
        select: {
          tenantId: true,
          sourceEntityType: true,
          sourceEntityId: true,
          targetEntityType: true,
          targetEntityId: true,
          label: true,
          reason: true,
          confidence: true,
          createdByUserId: true,
        },
      }),
    ).resolves.toEqual({
      tenantId,
      sourceEntityType: "VOICE_NOTE",
      sourceEntityId: "demo-voice-note-grid-follow-up",
      targetEntityType: "AI_PROPOSAL",
      targetEntityId: "demo-ai-proposal-grid-voice-note",
      label: "voice-proposal-source",
      reason: "Voice note transcript grounds the review-only proposal.",
      confidence: 0.82,
      createdByUserId: userId,
    });
  });

  it("keeps seeded e2e deep-link records present and tenant-scoped", async () => {
    const { tenantId } = await seedV1ReviewDemoData(prisma);

    await expect(
      prisma.person.findFirst({
        where: { id: "demo-person-anna", tenantId },
      }),
    ).resolves.toMatchObject({ id: "demo-person-anna" });
    await expect(
      prisma.company.findFirst({
        where: { id: "demo-company-nordic-industrials", tenantId },
      }),
    ).resolves.toMatchObject({ id: "demo-company-nordic-industrials" });
    await expect(
      prisma.meeting.findFirst({
        where: { id: "demo-meeting-grid-modernization", tenantId },
      }),
    ).resolves.toMatchObject({ id: "demo-meeting-grid-modernization" });
    await expect(
      prisma.aIProposal.findFirst({
        where: { id: "demo-ai-proposal-plm-teams-copilot", tenantId },
      }),
    ).resolves.toMatchObject({ id: "demo-ai-proposal-plm-teams-copilot" });
  });
});
