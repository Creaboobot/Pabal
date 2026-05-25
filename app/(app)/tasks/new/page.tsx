import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { PageHeader } from "@/components/app/page-header";
import { CockpitCard } from "@/components/cards/cockpit-card";
import { Button } from "@/components/ui/button";
import { TaskForm } from "@/modules/tasks/components/task-form";
import { getTenantAIProposalItemTaskConversionDraft } from "@/server/services/ai-proposal-conversions";
import { TenantScopedEntityNotFoundError } from "@/server/services/relationship-entities";
import { getCurrentUserContext } from "@/server/services/session";
import { getTenantTaskFormOptions } from "@/server/services/task-form-options";

export const dynamic = "force-dynamic";

type NewTaskPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function firstSearchParam(
  searchParams: Record<string, string | string[] | undefined>,
  key: string,
) {
  const value = searchParams[key];

  return Array.isArray(value) ? value[0] : value;
}

function conversionSource(
  searchParams: Record<string, string | string[] | undefined>,
) {
  const aiProposalId = firstSearchParam(searchParams, "sourceAIProposalId");
  const aiProposalItemId = firstSearchParam(
    searchParams,
    "sourceAIProposalItemId",
  );

  if (!aiProposalId && !aiProposalItemId) {
    return null;
  }

  if (!aiProposalId || !aiProposalItemId) {
    notFound();
  }

  return {
    aiProposalId,
    aiProposalItemId,
  };
}

export default async function NewTaskPage({ searchParams }: NewTaskPageProps) {
  const [params, context] = await Promise.all([
    searchParams,
    getCurrentUserContext(),
  ]);

  if (!context) {
    redirect("/sign-in?callbackUrl=/tasks/new");
  }

  const source = conversionSource(params);
  const [options, conversionDraft] = await Promise.all([
    getTenantTaskFormOptions(context),
    source
      ? getTenantAIProposalItemTaskConversionDraft(context, source).catch(
          (error) => {
            if (error instanceof TenantScopedEntityNotFoundError) {
              notFound();
            }

            throw error;
          },
        )
      : Promise.resolve(null),
  ]);

  if (conversionDraft?.conversionTargets.task) {
    redirect(conversionDraft.conversionTargets.task.href);
  }

  const commitmentId = firstSearchParam(params, "commitmentId") ?? null;
  const companyId = firstSearchParam(params, "companyId") ?? null;
  const meetingId = firstSearchParam(params, "meetingId") ?? null;
  const noteId = firstSearchParam(params, "noteId") ?? null;
  const personId = firstSearchParam(params, "personId") ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          conversionDraft ? (
            <Button asChild variant="ghost">
              <Link
                href={`/proposals/${conversionDraft.initialValues.sourceAIProposalId}`}
              >
                <ArrowLeft aria-hidden="true" className="mr-2 size-4" />
                Suggested update
              </Link>
            </Button>
          ) : null
        }
        description={
          conversionDraft
            ? "Review and edit the task before creating it. The suggested update status stays unchanged."
            : "Create a manual follow-up and link it to the relationship context that gives it meaning."
        }
        eyebrow="Follow-up"
        title="Create task"
      />

      <CockpitCard title="Task details">
        <TaskForm
          initialValues={
            conversionDraft?.initialValues ?? {
              commitmentId,
              companyId,
              meetingId,
              noteId,
              personId,
              taskType: "FOLLOW_UP",
            }
          }
          mode="create"
          options={options}
        />
      </CockpitCard>
    </div>
  );
}
