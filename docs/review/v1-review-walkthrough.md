# V1 Review Walkthrough

This walkthrough follows the current V1 review flow:

```text
Capture source memory -> review Suggested updates -> act through Tasks, Meetings, and Relationship attention
```

It uses the deterministic demo workspace created with
`SEED_DEMO_DATA=true pnpm prisma:seed`. The data is synthetic and idempotent.
The seed identifies the demo reviewer by `demo@pobal.local` and the workspace by
`demo-workspace`, and can repair deterministic demo-owned rows from older local
seeds. It does not call external providers, include real personal/customer data,
or safely normalize arbitrary non-demo records; use a disposable local database
if unrelated old data creates conflicts.

CI also runs a signed-in mobile Playwright smoke suite against this demo shape.
For local browser smoke checks, seed the demo workspace and run
`corepack pnpm test:e2e`. Local Playwright starts the Next.js dev server with
`corepack pnpm exec next dev --hostname 127.0.0.1 --port 3100`, so shells that
do not expose bare `pnpm` on `PATH` can still run the smoke suite. The suite
uses development auth only in non-production test environments. CI applies
migrations, reseeds deterministic demo data with `SEED_DEMO_DATA=true`, keeps
the earlier production build, starts it with
`pnpm exec next start --hostname 127.0.0.1 --port 3100`, then runs the same
browser suite with `PLAYWRIGHT_SKIP_WEB_SERVER=true` so Docker and Compose
checks stay behind a production-build smoke gate. That CI-only production smoke
sets `AUTH_TRUST_HOST=true` for `127.0.0.1:3100`.

## 1. Sign In

Open `/sign-in`.

- Local review: set `ENABLE_DEV_AUTH=true` and use the development sign-in
  option.
- Microsoft Entra sign-in appears only when the current Auth.js setup is fully
  configured for it.
- Build and review do not require Microsoft OAuth credentials.

## 2. Today

Open `/today`.

Review:

- primary cards for Tasks, Meetings, and Relationship attention;
- a secondary Suggested updates review queue;
- a unified action attention section that combines tasks and active
  commitments;
- the commitment ledger remaining reachable without competing with Tasks;
- deterministic relationship attention with source-linked reasons, including
  due Need review dates where present;
- recent active or warm relationships without linked actions staying out of the
  Today attention board.

Boundary: no notifications, reminder delivery, background jobs, AI
recommendations, or persisted relationship scores.

## 3. Search

Open `/search` and try keywords such as `Anna`, `Sofia`, `governance`,
`voice`, or `Harbor`.

Review:

- tenant-scoped keyword results;
- grouped record cards;
- links to existing detail pages.

Boundary: structured keyword lookup only. No semantic search, pgvector,
embeddings, AI ranking, external lookup, or background indexing.

## 4. People, Companies, And Affiliations

Open `/people`, `/people/companies`, and person/company detail pages for Anna,
Sofia, Nordic Industrials, HelioGrid, or Harbor Logistics.

Review:

- mobile-first people/company cards;
- person-company affiliations;
- LinkedIn and Sales Navigator URLs where present;
- related notes and meetings;
- relationship health cards.

Boundary: LinkedIn is manual user-provided context only. Pabal does not fetch,
preview, scrape, automate, or call LinkedIn/Sales Navigator.

## 5. Meetings And Notes

Open `/meetings`, a meeting detail page, and `/notes`.

Review:

- manual meeting detail and participants;
- snapshot-only participant handling in the grid briefing;
- recent notes index;
- source/sensitivity badges;
- pasted Teams/Copilot note source on the PLM governance meeting.

Use `/capture/meeting` to inspect the manual pasted-note capture flow.

Boundary: pasted text is stored as user-provided note content. There is no
Teams import, Microsoft Graph sync, AI extraction, or automatic task/commitment
creation.

## 6. Tasks And Commitments

Open `/tasks` and `/commitments`.

Review:

- `/tasks` as the unified action area for task and commitment action items;
- needs attention, upcoming, waiting, open without date, and recently completed
  grouping;
- `/commitments` as the commitment-specific ledger;
- linked people, companies, meetings, and notes;
- manual lifecycle actions such as complete/reopen/fulfil/cancel/archive.

Boundary: the unified action board is read-only. There is no reminder delivery,
notification, recurring task, automatic parsing, automatic task creation, AI
recommendation, or background job.

## 7. Opportunities

Open `/opportunities`, then needs and capabilities.

Review:

- active needs such as PLM governance RACI and grid enablement examples;
- optional `Review after` dates on Need create/edit, detail, and cards;
- capabilities such as governance mapping and responsible AI advice;
- source-linked manual context behind those records.

Boundary: opportunities are manual records. There is no automated matching,
scoring, outreach drafting, message sending, semantic search, embeddings,
reminder creation, or active introduction-suggestion workflow.

## 8. Suggested Update Review

Open `/proposals` and a suggested update detail page.

Review:

- source context;
- suggested update item status controls;
- explicit `Create task` / `Create meeting` links that open editable forms;
- proposed patch preview;
- needs-clarification items.

Boundary: suggested update approval is status-only. There is no proposal
application engine, automatic record mutation, automatic outreach, or
background job. Task and Meeting creation are separate user-confirmed form
submissions with SourceReference provenance.

## 9. Voice Notes

Open `/voice-notes` and a voice note detail page.

Review:

- transcript and reviewed transcript display;
- source context chips;
- retention metadata showing raw audio is not retained by default;
- speech-to-text provider state on voice capture;
- transcript-structuring provider state on the voice note detail page;
- "Create suggested update" confirmation flow when transcript structuring is
  available;
- disabled/unavailable explanation when provider configuration is missing.

Boundary: raw audio is not stored. Voice capture/transcription and transcript
structuring do not update business records automatically.

## 10. Meeting Prep Brief

Open a meeting detail page and choose `View prep brief`, or visit
`/meetings/[meetingId]/prep`.

Review:

- meeting overview;
- participant and company context;
- recent interactions;
- linked notes, tasks, commitments, needs, capabilities, and pending suggested
  updates;
- relationship health signals and source links.

Boundary: deterministic, read-only, source-linked, and not AI-generated.

## 11. Settings And Admin

Open `/settings`.

Review:

- `/settings/workspace` for workspace details;
- `/settings/members` for member cards and role/status controls;
- `/settings/features` for read-only feature readiness;
- `/settings/integrations` for Microsoft readiness and LinkedIn manual-only
  copy;
- `/settings/billing` for billing readiness.

Boundary: no invites, complex RBAC matrix, live Microsoft OAuth/sync, live
LinkedIn integration, live Stripe checkout, billing portal, webhooks, pricing,
plan enforcement, quotas, or payment collection.

## 12. Governance, Privacy, And Archive

Open `/settings/governance`, `/settings/privacy`, and `/settings/archive`.

Review:

- tenant-scoped audit log viewer with sanitized metadata;
- personal/workspace JSON exports;
- archive browser by record type;
- restore controls for supported archived records;
- read-only VoiceNote retention information.

Boundary: archive is reversible where supported and is not permanent deletion.
There is no account deletion, tenant deletion, purge job, retention automation,
raw audit metadata download, SIEM export, or legal/GDPR automation.

## Current V1 Limits

V1 deliberately does not include:

- semantic search, pgvector, embeddings, AI search, or external search;
- no proposal application engine or automatic target-record mutation;
- no live Microsoft Graph sync, email/calendar/contact ingestion, or Teams import;
- no live LinkedIn integration, scraping, monitoring, browser automation, or Sales
  Navigator sync;
- no live Stripe checkout, billing portal, webhooks, payment collection, or plan
  enforcement;
- no permanent deletion, retention jobs, account/tenant erasure automation, or
  legal advice;
- notifications, reminder delivery, recurring tasks, background jobs, automatic
  outreach, or message sending.
