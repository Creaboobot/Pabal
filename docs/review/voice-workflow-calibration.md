# Voice Workflow Calibration

This document records the Task 8 calibration pass for the voice workflow:
capture source memory, review the transcript, create review-only Suggested
updates, and keep any Task or Meeting conversion explicit.

## Scope

- Date: 2026-05-25.
- Runtime: isolated automation clone with a disposable PostgreSQL database on
  `127.0.0.1:55433`.
- Providers: OpenAI speech-to-text and OpenAI transcript structuring through the
  existing server-side provider adapters.
- Data: deterministic V1 review seed data plus two local duplicate "Alex
  Morgan" records to verify clarification behavior.
- Safety guard: the runner now refuses database targets unless `DATABASE_URL`
  points to a local disposable database by default.
- Secret handling: the OpenAI key was loaded into process environment only and
  was not written to source, Notion, or command output.

## Scenario Checklist

| ID | Scenario | Primary check |
| --- | --- | --- |
| `vw-01` | Anna governance follow-up | Follow-up, capability link, and sensitive budget context stay review-only. |
| `vw-02` | Peter MBSE meeting recap | Meeting recap produces useful task/commitment/need suggestions. |
| `vw-03` | Sofia grid modernization need | Potential introduction is held for clarification when intent is uncertain. |
| `vw-04` | Raj quiet-account attention | Relationship attention context does not become an automatic task. |
| `vw-05` | Ambiguous Alex mention | Duplicate person names become `NEEDS_CLARIFICATION`. |
| `vw-06` | Emma sensitive personal context | Personal context is flagged as handling guidance, not outreach copy. |
| `vw-07` | Nadia Azure migration capability | Capability capture remains source-linked and review-only. |
| `vw-08` | Manual LinkedIn context | User-provided LinkedIn text is treated as manual context only. |
| `vw-09` | Oliver export commitment | Commitment/task suggestion remains explicit and source-linked. |
| `vw-10` | Anna next-meeting prep | Prep context does not create automatic tasks. |
| `vw-11` | Thomas capability conflict caveat | Conflict caveat triggers clarification instead of unsafe intro creation. |
| `vw-12` | Low-information reminder | Missing person/company/topic becomes clarification or no-op. |

## Findings

The first real-provider run found one concrete provider-boundary issue: the
OpenAI structured-output schema allowed empty `explanation` strings even though
server validation requires non-empty explanations. The fix in this PR adds
`minLength: 1` to the OpenAI JSON schema for required explanation/title/summary
fields and covers it with a unit test.

After that fix, the final calibration run passed:

- 12 transcript-structuring scenarios completed.
- 4 synthetic WAV speech-to-text spot checks completed through the real
  speech-to-text adapter.
- Each speech-to-text spot check used a required WAV fixture and asserted
  expected-keyword coverage before the reviewed transcript was saved.
- 29 review-only proposal items were created.
- 7 proposal items were marked `NEEDS_CLARIFICATION`.
- 12 proposals remained `PENDING_REVIEW`.
- 0 Tasks, Meetings, People, Companies, Needs, Capabilities, Commitments,
  IntroductionSuggestions, or VoiceMentions were created or mutated by
  structuring.
- 48 related audit logs were written with safe metadata only.
- Audit metadata did not include transcript text, proposed patch text, provider
  payloads, raw AI output, authorization headers, or key markers.
- Mobile signed-in Playwright smoke passed for the voice notes, Suggested
  updates, settings/features, and seeded voice-note detail routes.

## Limitations

- Speech-to-text checks used local synthetic WAV files generated from the
  scenario text, not live mobile microphone recordings.
- The calibration runner records sanitized metrics only; it intentionally does
  not persist raw transcripts, provider payloads, or raw model output.
- Broader human walkthrough coverage remains part of the Task 12 regression
  pass. This Task 8 pass focused on provider quality, safety boundaries, and
  automated mobile route smoke.

## Re-run

Use a disposable database and local provider environment. The runner creates
calibration People, VoiceNotes, AIProposal, AIProposalItem, and audit records,
so it refuses non-local or non-disposable `DATABASE_URL` targets by default.

Allowed by default: `localhost`, `127.0.0.1`, or `::1` with a database name
containing `task8`, `calibration`, `test`, `local`, `dev`, `disposable`, or
`scratch`.

Do not run this against live user data. If a human intentionally confirms a
non-disposable target for a one-off diagnostic, set the exact override below
only for that shell:

```powershell
$env:PABAL_ALLOW_NON_DISPOSABLE_CALIBRATION='I_UNDERSTAND_THIS_WRITES_CALIBRATION_DATA'
```

Audio scenarios require WAV fixtures by default. Use `--no-audio` only for a
structuring-only calibration run; that mode skips speech-to-text validation and
must not be reported as synthetic WAV coverage.

```powershell
$env:DATABASE_URL='postgresql://postgres@127.0.0.1:55433/pabal_task8?schema=public'
$env:SPEECH_TO_TEXT_PROVIDER='openai'
$env:TRANSCRIPT_STRUCTURING_PROVIDER='openai'
$env:OPENAI_TRANSCRIPTION_MODEL='gpt-4o-mini-transcribe'
$env:OPENAI_STRUCTURING_MODEL='gpt-4o-mini'
corepack pnpm tsx scripts/runtime/run-voice-calibration.ts --audio-dir C:\path\to\wav-fixtures --output C:\path\to\voice-calibration-results.json
```
