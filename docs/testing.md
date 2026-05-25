# Testing

The scaffold uses:

- Vitest for unit and integration tests.
- Testing Library setup for future React component tests.
- Playwright configuration for mobile e2e smoke tests.

Core commands:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:unit
pnpm test:integration
pnpm test:e2e
pnpm audit:prod
```

Integration tests that touch tenancy use PostgreSQL through `DATABASE_URL`.
Locally, start PostgreSQL and apply migrations first:

```bash
docker compose up -d postgres
pnpm prisma:deploy
pnpm prisma:seed
pnpm test:integration
```

The Step 4A integration tests cover tenant-scoped person/company creation,
tenant-scoped reads and lists, cross-tenant relationship rejection, database
foreign-key enforcement for tenant-aware relations, source-reference validation,
and idempotent demo seed data.

The Step 4B-1 integration tests cover tenant isolation for tasks, commitments,
needs, capabilities, and legacy internal introduction suggestion records;
cross-tenant direct relation rejection; source-reference validation for 4B-1
records; and idempotent demo seed data.

The Step 4B-2 integration tests cover tenant isolation for AI proposals,
AI proposal items, voice notes, and voice mentions; polymorphic target pair
validation; cross-tenant direct relation rejection; source-reference validation
for 4B-2 records; proof that proposal item creation does not mutate target
records; and idempotent demo seed data.

The Step 5 unit tests cover the primary app navigation contract, protected app
route smoke rendering for `/today`, `/capture`, `/people`, `/opportunities`,
and `/search`, plus the protected shell redirect when no session context is
available. These tests mock the session and read-only app summary service so
they do not require a database.

The Step 6A tests cover people/company validation, route smoke rendering for
list/create/detail/edit screens, people and company create/edit/archive service
flows, cross-tenant access denial, and audit log creation without storing full
contact details or descriptions in audit metadata.

The Step 6B tests cover affiliation validation, route smoke rendering for
affiliation create/edit pages, tenant-aware create/edit/end/archive service
flows, transaction-safe primary affiliation handling, clearing primary state on
end/archive, tenant-safe related meeting/note summaries, cross-tenant
affiliation rejection, and audit log creation with minimal metadata.

The Step 7A tests cover meeting validation, route smoke rendering for
`/meetings`, `/meetings/new`, `/meetings/[meetingId]`,
`/meetings/[meetingId]/edit`, and
`/meetings/[meetingId]/participants/new`, meeting create/update/archive service
flows, participant add/remove, duplicate known-person participant rejection,
cross-tenant meeting and participant failures, source defaults, and audit log
safety without storing meeting summaries or participant contact snapshots.

The Step 7B tests cover note validation, route smoke rendering for
`/notes/new`, `/notes/[noteId]`, `/notes/[noteId]/edit`,
`/meetings/[meetingId]/notes/new`, and `/capture/meeting`, note
create/update/archive service flows, direct note links to meetings, people, and
companies, cross-tenant note read/write/link failures, pasted capture creating
exactly one meeting and one linked note, `TEAMS_COPILOT_PASTE` source metadata,
`NOTE -> MEETING` source references, proof that pasted capture does not create
AI proposals, tasks, commitments, needs, or capabilities, and audit safety
without pasted text or note bodies.

The Step 8A tests cover task validation, route smoke rendering for `/tasks`,
`/tasks/new`, `/tasks/[taskId]`, and `/tasks/[taskId]/edit`, manual task
create/update/complete/reopen/archive service flows, tenant-safe links to
people, companies, meetings, notes, commitments, and legacy internal
introduction suggestion records,
cross-tenant read/write/link failures, tenant-scoped task board summaries, and
audit safety without full descriptions or why-now rationale text.

The Step 8B tests cover commitment validation, route smoke rendering for
`/commitments`, `/commitments/new`, `/commitments/[commitmentId]`, and
`/commitments/[commitmentId]/edit`, manual commitment
create/update/fulfil/cancel/archive service flows, tenant-safe links to people,
companies, meetings, and notes, linked task display through the existing
`Task.commitmentId` relation, cross-tenant read/write/link failures,
tenant-scoped commitment board summaries, and audit safety without full
descriptions or sensitive payloads.

The PR 6 tests cover deterministic action-board grouping across existing task
and commitment board sections, source-specific links, relationship context
badges, and route smoke rendering for `/tasks` and Today using the unified
read-only action preview.

The Step 9 tests cover Suggested update review validation, safe proposed patch
preview masking/truncation, route smoke rendering for `/proposals` and
`/proposals/[proposalId]`, list/detail tenant isolation, approve, reject,
needs-clarification, approve-all, reject-all, dismiss actions,
deterministic proposal status rollup, proof that approval does not mutate
target records or create Tasks, explicit suggested-update-to-Task and
suggested-update-to-Meeting conversion through confirmed records,
`AIProposalItem` SourceReference provenance, duplicate conversion prevention,
cross-tenant conversion denial, tenant-scoped Today Suggested update review
summaries, and audit safety without proposed patch JSON or source text.

The Step 10A-1 tests cover need/capability validation, route smoke rendering
for `/opportunities`, `/opportunities/needs`, `/opportunities/needs/new`,
`/opportunities/needs/[needId]`, `/opportunities/needs/[needId]/edit`,
`/opportunities/capabilities`, `/opportunities/capabilities/new`,
`/opportunities/capabilities/[capabilityId]`, and
`/opportunities/capabilities/[capabilityId]/edit`, manual
create/update/archive service flows, tenant-safe links to people, companies,
meetings, and notes, cross-tenant read/write/link failures, tenant-scoped
Opportunities hub summaries, and audit safety without full descriptions or
sensitive payloads.

The Step 10A-2 tests cover legacy/internal introduction suggestion validation,
manual create/update/archive/dismiss service flows, links to needs,
capabilities, people, and companies, tenant-validated meeting/note provenance
through `SourceReference`, cross-tenant read/write/link/provenance failures,
self-introduction validation, audit safety without rationale text or source
content, and proof that the user-facing introduction routes now fail safely
with not-found instead of rendering active pages.

The Step 10B-1 tests cover deterministic relationship health computation,
threshold boundaries for active/stale/dormant signals, needs-attention
precedence, why-now reasons for tasks, commitments, needs, capabilities,
proposals, meetings, and notes, due Need `reviewAfter` dates, future review
dates that are not urgent, tenant-scoped and bounded Today relationship
attention summaries, source-record links on Today cards, active-only recent
context staying off Today, proof that legacy introduction records are not
surfaced as user-facing relationship attention reasons, cross-tenant
person/company signal denial, proof that signal computation does not mutate
records or write audit logs, and route smoke coverage for Today plus
person/company detail pages through the app-shell tests. The opportunities tests
also cover nullable
`reviewAfter`, clearing it to `null`, and safe audit metadata.

The Step 10C tests cover route smoke rendering for
`/meetings/[meetingId]/prep`, the meeting-detail prep link, tenant-owned prep
brief generation, cross-tenant meeting denial, known participant context,
snapshot-only participant safety, company context limited to meeting-linked
companies, related notes/tasks/commitments/needs/capabilities and review-only
proposals, source-reference provenance, cross-tenant exclusion, proof that
legacy introduction records are filtered out of user-facing prep output, and
proof that prep generation does not mutate records or write audit logs.

The Step 11A-1 tests cover speech-to-text provider factory selection, mock
provider output, OpenAI adapter missing-key failure, build/runtime environment
shape without `OPENAI_API_KEY`, audio MIME/size/duration validation, mocked
VoiceNote transcript persistence with `audioRetentionStatus=NOT_STORED`,
tenant-safe source-context validation, safe audit metadata without transcript
text or provider payloads, API route error handling, and proof that
transcription does not create `VoiceMention`, `AIProposal`, or
`AIProposalItem` records.

The Step 11A-2 tests cover the Capture voice link, voice capture/detail/edit
route rendering, deterministic MediaRecorder component states, local-only
provider readiness display, upload success and safe failure handling with a
mocked API, disabled upload when transcription is not configured, transcript
review/update, archiving, cross-tenant VoiceNote/source-context denial, safe
audit metadata, and proof that review actions do not create `VoiceMention`,
`AIProposal`, or `AIProposalItem` records.

The Step 11B tests cover transcript-structuring provider factory selection,
local-only transcript-structuring readiness display, mock provider output,
OpenAI adapter missing-key failure, strict structured output validation,
VoiceNote-to-proposal creation with mock output, preference for edited
transcript text, duplicate active proposal prevention, ambiguous entity
resolution into `NEEDS_CLARIFICATION`, cross-tenant VoiceNote and target
resolution safety, safe audit metadata without transcript/raw AI/proposedPatch,
and proof that structuring does not mutate people, companies, tasks,
commitments, needs, capabilities, legacy introduction suggestion records, or
voice mentions.

The Step 12A tests cover the Microsoft Graph readiness settings route, the
settings link to `/settings/integrations`, provider factory selection, disabled
provider behaviour, mock-provider local/test behaviour, production rejection of
the mock provider, normalized DTO shape without raw Graph response fields,
environment validation without Microsoft Graph secrets, and proof by provider
boundary that no live Graph calls, sync jobs, or calendar/email/contact
ingestion paths are implemented.

The Step 12B tests cover LinkedIn/Sales Navigator URL validation, rejection of
non-LinkedIn and non-HTTPS URLs, proof that URL validation performs no network
call, person create/edit persistence for manual URL fields, LinkedIn
user-provided note creation, note source validation and badge labels,
meeting-form rejection of the LinkedIn source, cross-tenant LinkedIn note link
failures, settings-card rendering, safe audit metadata without full URLs or
pasted content, and proof that no LinkedIn provider/API/scraper/job surface is
added.

The Step 13A tests cover route smoke rendering for `/settings/workspace`,
`/settings/members`, and `/settings/features`, settings hub links, workspace
name update authorization, tenant-scoped member lists, owner-only role/status
mutations, cross-tenant membership mutation rejection, last-active-owner
demotion/deactivation protection, membership deactivation without hard delete,
reactivation, read-only feature registry states, and safe audit metadata.

The Step 13B tests cover `/settings/billing` rendering, settings hub billing
links, non-admin billing access failure, disabled/mock billing provider factory
behaviour, production rejection of the mock provider, unsupported-provider
failure, optional billing/Stripe environment parsing, normalized DTOs, and
guards proving no checkout, portal, webhook, pricing routes, billing schema, or
payment-data fields are added.

The Step 14A tests cover `/settings/governance` rendering, settings hub
governance links, non-admin governance access failure, tenant-scoped audit log
reads, cross-tenant and tenant-null log exclusion, action/entity/actor/date
filters, cursor/limit pagination, metadata display sanitization, long-value
truncation, nested/array summaries, and proof that audit viewing does not mutate
or create audit rows.

The Step 14B tests cover `/settings/privacy` rendering, settings hub privacy
links, personal export for the authenticated user's active-workspace
contribution, workspace export for owner/admin users, non-admin workspace export
denial, tenant-scoped export queries, cross-tenant exclusion, stable versioned
JSON metadata/counts, business content inclusion only when in scope, raw audio
and audio storage-key exclusion, sanitized audit-log metadata inside exports,
safe export-request audit logs without exported content, and guardrails proving
no deletion workflow, CSV/ZIP export, background job, or external storage route
is added.

The Step 14C tests cover `/settings/archive` rendering, settings hub and privacy
links to archive controls, owner/admin archive access, non-admin denial,
tenant-scoped archive lists, cross-tenant exclusion, record-type filtering,
restore clearing `archivedAt`, person restore mapping `ARCHIVED` relationship
status to `UNKNOWN`, safe restore audit metadata without bodies/transcripts, and
guardrails proving no permanent deletion routes, retention jobs, purge jobs, or
audit-log deletion/editing are added.

The Step 15B-1 tests cover sign-in page states for development auth, configured
Microsoft Entra auth, and missing-provider review guidance; basic structured
search results and tenant isolation; `/notes` and `/voice-notes` index route
smoke coverage; stale governance copy removal; and stronger audit write-time
sanitization for sensitive keys, suspicious values, long strings, arrays, and
nested objects. Search tests assert the boundary remains structured keyword
lookup only, with no AI, embeddings, semantic ranking, or external search.

The Step 15B-2 tests cover the top-level V1 review demo seed. They verify that
the seed is idempotent, creates representative records across the major V1
flows, includes Teams/Copilot and LinkedIn user-provided source examples,
includes archived records and voice retention metadata, and keeps seeded audit
metadata synthetic without note bodies, transcripts, provider payloads, tokens,
or proposed patch dumps. They also cover reset-safety for deterministic
demo-owned rows: existing `demo@pobal.local` users and `demo-workspace` tenants
with non-canonical internal ids are reused, stale seeded `SourceReference`
tenant/source/target links are repaired, seeded e2e deep-link records remain
tenant-scoped, and repeated seed runs do not create duplicate demo users,
tenants, memberships, or record counts. The seed does not claim to normalize
arbitrary non-demo data. Lightweight documentation guard tests verify the V1
review walkthrough exists and that README search copy keeps semantic search,
pgvector, and embeddings out of the implemented capability set.

The Playwright smoke tests cover unauthenticated redirect behaviour, the health
endpoint, and a signed-in mobile V1 review path. The signed-in setup uses the
existing development auth provider with `ENABLE_DEV_AUTH=true` inside the
Playwright web server environment. That provider remains unavailable in
production. CI applies migrations with `prisma:deploy`, reseeds deterministic
V1 review demo data with `SEED_DEMO_DATA=true`, then runs the browser suite.
The signed-in suite verifies review-critical routes including Today primary
cards, unified action attention, Capture source-memory paths, Search,
people/companies, meetings, notes, voice notes, and Tasks as the unified action area.
It also checks the commitment ledger, opportunities with Needs and Capabilities,
Suggested updates at `/proposals`, settings/admin, provider readiness, billing,
governance, privacy, archive, plus deterministic seeded deep links.

The browser suite does not call real OpenAI, Microsoft, LinkedIn, Stripe, or
other external providers. Playwright runs in a mobile viewport to match the
primary product surface.

Vitest runs test files serially because the integration suite uses a shared
test database and resets tables between cases.

CI runs Prisma generation, validation, migrations, seed, lint, typecheck,
Vitest, production build, Playwright browser installation, deterministic V1
demo seed, signed-in Playwright smoke tests, Docker build, Docker Compose
config, and Docker Compose PostgreSQL health verification.
