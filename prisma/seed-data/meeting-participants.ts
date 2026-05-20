import {
  type MeetingParticipantRole,
  type Prisma,
  type PrismaClient,
} from "@prisma/client";

type SeedClient = PrismaClient | Prisma.TransactionClient;

export type DemoMeetingParticipantSeed = {
  id: string;
  tenantId: string;
  meetingId: string;
  personId: string | null;
  companyId: string | null;
  nameSnapshot: string | null;
  emailSnapshot: string | null;
  participantRole: MeetingParticipantRole;
  createdByUserId: string;
  updatedByUserId: string;
};

export async function upsertDemoMeetingParticipant(
  db: SeedClient,
  participant: DemoMeetingParticipantSeed,
) {
  const [existingById, existingByNaturalKey] = await Promise.all([
    db.meetingParticipant.findUnique({
      where: { id: participant.id },
      select: { id: true },
    }),
    participant.personId
      ? db.meetingParticipant.findFirst({
          where: {
            tenantId: participant.tenantId,
            meetingId: participant.meetingId,
            personId: participant.personId,
          },
          select: { id: true },
        })
      : Promise.resolve(null),
  ]);

  if (
    existingById &&
    existingByNaturalKey &&
    existingByNaturalKey.id !== existingById.id
  ) {
    throw new Error(
      `Cannot seed deterministic meeting participant ${participant.id} because another row already uses the same demo tenant/meeting/person natural key. Use a disposable local database or remove that explicit conflict.`,
    );
  }

  const data = {
    tenantId: participant.tenantId,
    meetingId: participant.meetingId,
    personId: participant.personId,
    companyId: participant.companyId,
    nameSnapshot: participant.nameSnapshot,
    emailSnapshot: participant.emailSnapshot,
    participantRole: participant.participantRole,
    createdByUserId: participant.createdByUserId,
    updatedByUserId: participant.updatedByUserId,
  };

  if (existingByNaturalKey && existingByNaturalKey.id !== participant.id) {
    return db.meetingParticipant.update({
      where: { id: existingByNaturalKey.id },
      data: {
        id: participant.id,
        ...data,
      },
    });
  }

  return db.meetingParticipant.upsert({
    where: { id: participant.id },
    create: {
      id: participant.id,
      ...data,
    },
    update: data,
  });
}
