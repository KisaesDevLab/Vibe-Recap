# STATE.md — Vibe Recap build status

Updated by Claude Code at the end of each phase. Read after CLAUDE.md, docs/PLAN.md, docs/PHASES.md.

## Phase status

| Phase | Status | Notes |
|---|---|---|
| 1 Skeleton, compose, auth, first admin | done 2026-09-05 | images build; unit + integration tests green; compose smoke test on Windows dev box, not yet on the M6 |
| 2 Upload, storage, encryption, clients, jobs | done 2026-09-05 | age storage on both sides, staging via worker queue, batches/jobs/clients UI; tests green; stack smoke-tested locally |
| 3 Extraction, profiles, recon | done 2026-09-05 | 6/6 layouts match `.expected.json` exactly; recon gate, exceptions, re-extract, extraction panel; pipeline orchestrator with resume points |
| 4 OCR fallback | done 2026-09-05 | rasterize + Ollama OCR + invisible text-layer overlay; 90 s per-page cap; tested with a stand-in OCR engine, not yet against real GLM-OCR |
| 5 Script, validator, verifier | done 2026-09-05 | prompt + Ollama client + 3-attempt loop, Python validator with TS mirror, independent verifier (own PDF pass) with page/label evidence; golden scripts pass on all 6 layouts; script editor + verification panel |
| 6 Render, review, approval | done 2026-09-05 | Kokoro per-sentence narration, Jinja/Playwright slides, ffmpeg xfade mux, VTT/TXT; approve with three-hash snapshot, reject, re-render, bulk approve; whole-pipeline test produces an MP4. Passkeys/TOTP deferred (Q25) |
| 7 Release and download | done 2026-09-05 | release, role/state-gated downloads with one audit row each, package ZIP, batch release-all and download-all (ZIP of ZIPs), delivered checkbox, dashboard filters |
| 8 Retention and purge | done 2026-09-05 | hourly purge is the only deleter; time-travel tests at the window edge; legal hold; purge-now with dry-run preview; per-client purge with typed confirmation; orphan quarantine at startup; retention settings page + CSV report |
| 9 Users, audit UI, licensing, backup, docs | done 2026-09-05 | users CRUD with invites and last-admin protection, audit log UI + CSV, licensing with grace and read-only gate, general settings + Test Ollama, settings/profile export-import, GHCR workflow with SBOM, INSTALL.md final. Ship gate (a non-author CPA follows INSTALL.md on a fresh host) not yet exercised. Licensing removed later the same day (Q49) |

## Not yet verified (needs the M6 or real inputs)

- `docker compose up --build` on the reference box (Ubuntu 24.04). Everything so far ran on a
  Windows 11 dev box under Docker Desktop, where the stack came up, staged uploads through the real
  worker, extracted and reconciled fixtures, and rendered videos in tests.
- A real UltraTax return from the practice (Phase 3 success criterion). Only synthetic fixtures exist.
- GLM-OCR's real output format (Q19). OCR tests use a stand-in engine.
- The ship gate: a CPA who is not the author following INSTALL.md on a fresh host.

## Verified end to end on the dev box (2026-09-05)

`scripts/smoke-e2e.py` with the Lacerte single/itemized fixture against the compose stack and the
real `qwen3:8b`: upload staged in 0.3 s, ingest through recon in 0.5 s, script accepted on the
second attempt (2 m 40 s on this CPU), 23 verification items with 0 flagged, narration 38 s,
slides 1.5 s, mux 18 s; a 122.7 s 1920x1080 H.264/AAC video reached `needs_review` 3 m 40 s
after upload. Approve, release, and the package ZIP download then worked through the API.
A second run after the router and appliance changes (CCH head-of-household fixture with Kansas
and Missouri returns, local Ollama fallback since no router token): script accepted on the
second attempt, 32 verification items with 0 flagged, 130.8 s video, `needs_review` in 4 minutes.
Earlier runs on the same box surfaced and fixed: the 180 s model timeout (now 600 s), scripts
under 250 words (prompt now states the target), an allowed observation delta being called the
total tax (verifier now feeds back into the retry loop), and the "tax year exactly once" rule
(relaxed, Q36). Screenshots in `docs/screenshots/` come from this run.

## Q&A outcomes and post-plan work (2026-09-05)

- Vibe AI Router is the default script provider (Q37); bundled Ollama is the local option. The
  worker reaches the router only through a socat relay so it never joins a network with an
  internet route. `recap_script` is registered by the API at startup.
- Licensing was removed entirely (Q49, 2026-09-05): no key, no server, no read-only gate, no
  `licenses` table (migration 0004 drops it). The product is PolyForm-licensed, nothing more.
- Verified against the real Vibe-AI-Router dev server (0.0.27) on this box: admin login, app
  token mint, `POST /v1/task-classes/register` (created `recap_script`, `local_only`), and a
  completion that returned `policy_blocked` with Recap's operator message, which is the expected
  state until an admin binds a model to the class. A served completion needs a bound model
  (router console > Policies); not exercised here.
- Vibe Appliance packaging lives in `.appliance/` (Q38) and was applied to the Vibe-Appliance
  repo (manifest, overlay, env template, emergency port 5183, preflight list); its 34 manifest
  tests pass with Recap included. Not yet exercised on an appliance host.
- Real returns (Q43): two UltraTax 2025 client copies (one all-refund with zero total tax, one
  balance due with a penalty, both with Missouri) run end to end on the live dev stack with
  qwen3:8b: extraction reconciles, the scripts pass every verification item (34 and 38), and the
  videos render. Four verifier gaps found by those runs are fixed and covered by tests;
  `worker/tests/test_real_returns.py` re-checks any PDFs under `tests/fixtures/real/`. The other five vendor profiles remain
  validated on synthetic fixtures only; real samples are the next thing to ask for.
- UltraTax only (Q45): staging skips other vendors' packages; scanned packages pass to OCR.
- Feedback (Q46): thumbs up/down per job with reasons, 90-day retention hold on thumbs-down,
  Settings › Quality with counts, dismiss, and a diagnostic bundle per case.
- Revision requests (Q40): `job_revisions` table, `POST /api/jobs/:id/revisions`, worker
  `revise()` in `script/generate.py`, `RevisionKept` restores the previous status on rejection,
  "Ask for changes" panel on the job page. Exercised live on 2026-09-05 with qwen3:8b: the
  revision applied in one attempt, re-verified (39 items, 0 flagged), re-narrated and re-muxed,
  and the job returned to needs_review with a new script hash.

- Accounts (Q48, 2026-09-05): `/account` change-password page for every role with a forced visit
  while `must_change_password` is set; self-service password reset by email (hashed one-hour
  tokens in Redis, single use, every session ended); admin *Email reset link*; invites emailed
  when email is on. Outgoing email is Emailit's v2 API from the API container (`services/email.ts`,
  fake client in tests), configured under Settings › Email with the key masked and kept out of
  exports. 16 new API tests. Not yet exercised against the real Emailit service: needs a key and
  a verified sending domain from Kurt.

## Narration and delivery wording (2026-09-11)

- Spoken money (Q52): Kokoro's phonemizer says "dollar one thousand" for "$1,000". `tts.speakable()`
  rewrites amounts into words immediately before synthesis ("1,000 dollars", "1 dollar",
  "1,234 dollars and 56 cents", "1.2 million dollars", "negative 500 dollars"). It touches only the
  audio: the captions, the transcript, the validator, and the verifier all still see the written
  `$1,000`. Decimals are spelled out for the same reason ("11 point 7%"): espeak reads the decimal
  point as the end of the sentence when the number ends one, so "Your rate was 11.7%." came out as
  "eleven. seven percent". The `%` sign itself is fine. Covered by `test_render.py`.
- Closing section (Q50): the recap is delivered *with* the finished return, not ahead of a review
  meeting. Prompt rule 9 now forbids mentioning a meeting, an appointment, payment options, or
  anything the client must do, and asks for "your complete copy is on its way; contact us with any
  questions"; the voice rule and the default sign-off sentence changed to match, as did the next
  slide's heading and the three golden scripts. `test_verify.py` anchored its injected-PII strings
  on the new closing text.
- Per-user voice (Q51): `users.voice` (migration `0005_user_voice`), set at *Your account*
  (`PUT /api/auth/preferences`, returned on `/api/auth/me`, `VOICES` moved to `packages/shared`).
  The worker resolves uploader's choice -> firm setting -> `af_heart` in `tts.resolve_voice()` at the
  `tts` step, so re-rendering picks up a changed preference. Settings › General sets the firm default.

## Releases

- v0.1.0 (2026-09-05): first release, all nine phases.
- v0.6.4 (2026-12-07): `@kisaesdevlab/vibe-auth` client 1.0.28 -> 1.0.30: when authentik does not
  answer, `/auth/oidc/start` redirects to `/login?vibe_auth_error=idp_unreachable` and the sign-in
  page says so (no blank 502); the callback's token exchange, JWKS and userinfo wait
  `VIBE_OIDC_TIMEOUT_MS` (default 15000) with one retry, failing with `idp_timeout` /
  `idp_unreachable`. The api's request log no longer writes query strings (the OIDC callback's
  `code`/`state`) or password-reset and invite tokens (PR #3).
- v0.6.3 (2026-12-07): `@kisaesdevlab/vibe-auth` client 1.0.5 -> 1.0.28 (Q76): the login CSRF
  cookie binds sign-in to the browser that started it (start and callback must use the
  `VIBE_OIDC_PUBLIC_URL` address), `return_to` refuses control characters and backslashes, Test
  connection keeps the admin's session (`rebindIdentity`, D34), last-admin floor and `breakglass
  verify` through the package. Worker image: `libatomic1` for Playwright 1.65's node driver.
- v0.6.2 (2026-10-06): a return / e-sign link on a share, shown as a button on the watch page
  after the client verifies (Q75); migration 0011.
- v0.6.1 (2026-10-02): the watch host through the Vibe Appliance (Q74): a `watch` surface in the
  manifest, the api's watch-only listener on 3001, Twilio from the appliance's Email & SMS
  settings; appliance manifest and env template brought level with the appliance's copies.
- v0.6.0 (2026-10-02): client sharing (Q73): a verified 7-day watch link through a Cloudflare
  tunnel, one-time code by email or Twilio text, optional last-4 check, 5 sessions, stream only,
  cooldown and lock; the first watch ticks Delivered. Migration 0010. Not yet tried against a real
  tunnel, Emailit send to a client, or Twilio.
- v0.5.0 (2026-10-01): UltraTax line-mapping fixes from a third real return (Q67); preparer
  overrides of misread figures (Q66); Schedule 1 by kind of income (Q69); verifier false
  positives fixed (Q70); router calls get an 8000-token output budget so Claude Sonnet 5.5's
  default thinking no longer truncates the script, and a cut-off reply is reported as such (Q71);
  `capture_ai_exchanges` and the job page's AI exchanges viewer (Q72). Migrations 0008 and 0009.
- v0.4.1 (2026-09-22): Kurt's answers to Q62 to Q65 recorded; `VIBE_OIDC_REQUIRE_MFA_AMR` shown in
  `.env.example`; the appliance manifest sync (Vibe-Appliance PR #13) merged.
- v0.4.0 (2026-09-22): optional single sign-on through Vibe Auth (Q57 to Q62), verified in a real
  browser against a real authentik; `scripts/sso-browser-check.py`; the appliance manifest gains
  the `sso` block and the `/auth/*` matcher.
- v0.3.0 (2026-09-11): purge a single job from its own page (Q53); re-render one job in another
  voice, 16 English Kokoro voices instead of 4, and a warning when a video is older than the script
  beside it (Q54-Q56).
- v0.2.1 (2026-09-11): narration spells out decimals ("11 point 7%"); espeak had been reading
  "11.7%" at the end of a sentence as "eleven. seven percent" (Q52).
- v0.2.0 (2026-09-11): everything after the first release — UltraTax-only staging and feedback
  (Q45, Q46), the appliance seed-admin and cookie fixes (Q47), accounts and outgoing email (Q48),
  licensing removed (Q49), the delivery-note close (Q50), per-user narration voices (Q51), and
  money spoken as "1,000 dollars" (Q52).

## Per-job purge (2026-09-11)

- Q53: `POST /api/jobs/:id/purge-now` (admin, types the job's short id) and a danger card on the job
  page. `collectCandidates()` takes a `{ clientId, jobId, everything }` scope now, so the single-job
  purge is the same `runPurge()` code as the hourly run — one `file.purge` audit row per file plus a
  `job.purge_now` row, the job flips to `purged`, sibling jobs are untouched. Refused on an already
  purged job, a queued/processing job, a client on legal hold, or a job held by a thumbs-down.
  Covered by two tests in `retention.integration.test.ts`.

## Voice per job, more voices, stale-video warning (2026-09-11)

- Q54: `jobs.voice` (migration `0006_job_voice`) is a per-job override set through
  `POST /api/jobs/:id/rerender` `{ voice }` — a code sets it, `null` clears it, absent keeps it. The
  Video card on the job page shows a voice picker beside Re-render for `needs_review`, `rejected`
  and `failed` jobs. `tts.resolve_voice()` resolves job -> uploader -> firm -> `af_heart`.
- Q55: the picker now offers 16 English voices instead of 4. They were always inside
  `voices-v1.0.bin` (54 voices; the other 26 are for languages `lang="en-us"` cannot use). Labels
  carry Kokoro's published grade; `VOICES` in `packages/shared/src/enums.ts` and in
  `worker/recap/render/tts.py` must stay in step.
- Q56: a job can show a new script beside old narration when a re-render failed part way, because a
  failure leaves the previous video in place. The Video card now compares the video file's timestamp
  with the script file's and warns when the video is the older of the two.

## Single sign-on through Vibe Auth (2026-09-20)

Merged to `main` 2026-09-20 on Kurt's instruction (Q61); released as v0.4.0 on 2026-09-22 after the real-browser check below. Q57 to Q62; operator notes in `docs/sso.md`.
Kurt's Q&A the same day confirmed the four open choices as built: the package stays restricted,
break-glass is password-only until TOTP exists, `vibe-partner` maps to admin, and *Sign out* ends the
Recap session only.

- The api embeds `@kisaesdevlab/vibe-auth` 1.0.5 and serves `/auth/*` (`src/lib/vibeAuth.ts`,
  registered right after the auth plugin). Modes `local` (default) / `both` / `oidc_only`. A
  single sign-on yields an ordinary `sessions` row and `recap_sid` cookie; the SPA gets its CSRF
  token from `/api/auth/me` as after any reload. `src/lib/vibeAuthUsers.ts` is the user adapter,
  role map and audit sink; `src/vibeAuthAdapter.ts` serves the `breakglass` CLI, which the image
  exposes as an entrypoint subcommand and a PATH shim.
- Migration `0007_vibe_auth`: the package's three tables, `sessions.oidc_*`, `users.sso_only`.
- Beyond the Vibe Auth plan: accounts created by single sign-on cannot self-reset (Q59); role sync
  never demotes the last active admin; the break-glass account is guarded in every mode and is
  neither a first admin nor "another admin" (Q58); `/setup` is refused in `oidc_only`;
  `rotate-master-key` re-wraps a saved client secret.
- Web: `LoginPanel` around the password form, `/login/local`, Settings › Authentication, badges
  and disabled actions under Settings › Users, sign-out through `/auth/oidc/logout?local=1` for a
  single sign-on session.
- Routing: `/auth/*` to the api in the Caddyfile, the Vite proxy and the appliance manifest, which
  also gained `requires: ["identity"]` and the `sso` block (validates against the appliance schema).
- Verified: 104 api tests (88 existing + 16 in `sso.integration.test.ts` against a fake identity
  provider), web typecheck and tests, the api image builds with the token as a BuildKit secret and
  carries none of it, `breakglass status --json` runs inside that image from the entrypoint's
  working directory.
- **Verified 2026-09-22 in a real browser against a real authentik**: the dev box's
  `vibe-auth-test` stack (authentik 2026.8.2 behind the broker on `localhost:18080`), Recap on
  `https://localhost` built from `main`, registered by hand as in `docs/sso.md`.
  `scripts/sso-browser-check.py` drives headless Chromium through the *Sign in with …* button,
  authentik's password, TOTP-enrolment and TOTP-validation stages and the redirect back: 14/14.
  `recap_sid` (SameSite=Strict, HttpOnly, Secure) survives the cross-site hop from
  `http://localhost:18080` to `https://localhost`, the SPA's `/api/auth/me` sees the account created
  on first sign-in (`vibe-manager` → preparer, `sso_only` set, one `auth_identities` row),
  `/auth/oidc/logout?local=1` ends the Recap session only, and a second sign-in links the same
  account. Audited as `vibe.auth.user.provisioned`, `vibe.auth.login.success`, `vibe.auth.logout`.
  Two things bit on the way and are now in `docs/sso.md`: authentik refuses a TOTP code reused
  inside its 30 s window, and a Vibe Auth stack has its own service called `postgres`, so an api
  container joined to that network must name Recap's database by container name.
- **Not yet exercised**: anything on an appliance (`vibe identity register vibe-recap`, the
  break-glass provisioning through the console). The vendored manifest and env template in
  `Vibe-Appliance` were synced from `.appliance/` on 2026-09-22 (branch `feat/vibe-recap-sso`),
  which is step 2 of the checklist in `docs/sso.md`; steps 3 and 4 run on the box.
- Q60 is settled: the `Vibe-Recap` repository can read the package (the publish run of
  2026-09-21 passed `npm ci`), and the package stays restricted. Building locally:
  `NODE_AUTH_TOKEN=$(gh auth token) docker compose build`.
- Dev box: Vibe-1099's test containers hold ports 55432/56379; run Recap's tests against other
  ports with `TEST_DATABASE_URL` / `TEST_REDIS_URL`.

## Extraction overrides and UltraTax line mapping (2026-09-24)

Kurt reported a third real return (MO resident with an AR nonresident return) failing
`total_income_foots` and `result_foots`, asked for figures to be overridable with a log for later
profile work (Q66), and for every line to be proven against the return (Q67).

- **Overrides (Q66).** `extraction_overrides` table (migration `0008_extraction_overrides`);
  `POST /api/jobs/:id/extraction-overrides` (batch, one reason, preparer), `DELETE
  …/extraction-overrides/:overrideId`, `GET /api/extraction-overrides?days=&format=csv` (admin).
  The worker reads active rows at `extract` (`Db.active_overrides`) and `recap/extract/overrides.py`
  applies them before the effective rate, observations and recon; `extraction.json` gains
  `overrides` (with the mapper's value and `matches_extracted`) and `evidence` (page, line, label
  per figure). An override may supply a required line the mapper missed. UI: *Override a misread
  figure* on the job's Extraction card, overridden rows badged, the list with Remove; Settings ›
  Quality lists the log with counts by field and a CSV. Purge clears the amounts in a purged job's
  override rows. Feedback bundles carry the override history.
- **Mapper and profile fixes (Q67)**: paired rows keyed by the number beside the amount column
  (`_row_key`: 2b–6b never matched on UltraTax before), inner-column amounts no longer disqualify
  a value row, line 36 read from the inner column, a blank prior-year comparison cell no longer
  borrows the current year's amount, state figures from per-state rules (`state.by_state`, MO-1040
  and AR1000F/NR) with no generic fallback, `state_<CODE>_figures_found` recon check, resident
  state listed first. The synthetic MO page now prints real MO-1040 labels; fixtures regenerated.
- **Evidence**: all three real returns pass recon; `worker/tests/test_real_returns.py` (the
  identify/verifier checks it had, plus new ones) requires 22 federal figures and each state's
  result to match the return's own comparison reports, read with an independent parser;
  `worker/tests/test_ultratax_geometry.py` fills every Form 1040 line on the real UltraTax layout
  (template `tests/fixtures/ultratax-2025-1040-geometry.json`, form text and positions only, from
  `scripts/make-geometry-template.py`). `python -m recap.diagnose <jobId>` for the next misread.
- **Not yet exercised**: the override flow in a browser on the live stack, and migration 0008 on
  an existing database (it ran only in the test database). The job in Kurt's report needs
  **Re-extract** once the new worker image is running; with these fixes it reconciles without an
  override.
- **Open for Kurt**: Q68, whether a Missouri refund should be narrated before or after the
  estimated tax penalty (built: MO-1040 line 53, as printed). State taxable income is still not
  read for MO or AR (it is not narrated or shown).

## Schedule 1 by kind of income; verifier false positives (2026-10-01)

Kurt asked for business, farm, rental and the like to be identified instead of one Schedule 1
figure (Q69), and reported a job rejected at `script` on two verification flags (Q70).

- **Extraction.** `schedule_1` in extraction.json: `taxable_refunds`, `alimony`, `business`,
  `other_gains`, `rental_partnership`, `farm`, `unemployment`, `other` (Schedule 1 lines 1, 2a,
  3 to 7, 9), read by optional profile lines on the `schedule_1` page. That page's classifier now
  also requires "Additional Income": Schedules C, E and F quote "Schedule 1 (Form 1040)" and were
  classified as Schedule 1 before (harmless then, nothing read the page).
- **Recon.** `schedule_1_foots` (lines sum to Form 1040 line 8) runs only when a line was read.
- **Narration and slide.** `recap/schedule1.py::breakdown` gives the kinds when they foot, else
  nothing; `build_facts` and `income_bars` then fall back to "other income". The income slide
  tightens its rows past eight bars.
- **Verifier.** Reads Schedule 1 lines 3, 5, 6, 7 itself; "qualified business income" is not
  business income; a Schedule 1-A page is not Schedule 1. Q70: an amount belongs to the figure
  named nearest to it, and a state named in the greeting sentence is not a person.
- **UI and overrides.** Lines with an amount show indented under line 8 in the extraction panel;
  all eight are in `OVERRIDE_FIELDS` and `overrides.SECTIONS`; `allowed_amounts()` and its
  TypeScript mirror include `schedule_1`.
- **Tests.** `test_schedule1.py`; the UltraTax geometry template now carries Schedule 1 Part I
  (regenerated from return C, Form 1040 pages byte-identical) and the geometry test fills lines
  1 to 7 and 9, with 8b to 8u in the inner column to prove nothing leaks. All three real returns
  foot, and the verifier agrees with the extraction on each. The six synthetic layouts print the
  full Part I; `mfj-refund-mo` splits its $2,000 into business $3,200 and Schedule E -$1,200.
- **Existing jobs** have no `schedule_1` until re-extracted; they keep narrating "other income".
- **Not verified on the box:** no live job was run (no stack on the dev box today); a real script
  attempt with the new facts has not been seen. Where 8a to 8z print on UltraTax's Schedule 1 is
  assumed to be Form 1040's inner column (no real return fills one).
- **Open for Kurt**: splitting Schedule E (Q69); keeping rejected script attempts (Q70).

## Client sharing (2026-10-02)

Kurt asked for a secure, easy way to get the video to the client (Q73). It amends L11, L12 and
non-negotiables 3, 4 and 8. Setup and rules: `docs/sharing.md`.

- **API.** `job_shares` and `share_events` (migration 0010). `services/shares.ts` holds the rules
  (token, code, last 4, sessions, cooldown and lock, expiry sweep, purge hook); `routes/shares.ts`
  is the staff side (create, revoke, re-issue, timeline, Settings › Sharing, test text);
  `routes/watch.ts` is the client side (server-rendered page, code, verify, ranged video,
  captions). `services/sms.ts` is the Twilio client; email reuses Emailit with two new templates.
  The `/watch/` routes check their own origin (the auth plugin's allow-list skips them) and their
  token is masked in request logs (`logger.ts::maskUrl`). The 10-minute cron also wipes expired
  shares; a job purge wipes its shares and nulls IP and browser on its timeline.
- **Web.** Share with client card on the job page (form, shares with revoke/re-issue, client
  activity); Settings › Sharing (on/off, watch address, Twilio).
- **Infra.** Caddy site `http://:8088` (watch only, `Cf-Connecting-Ip` as the client address),
  `cloudflared` service under compose profile `share`, `/watch/*` on the staff host too (Caddy,
  Vite, appliance manifest). New env: `SHARE_PUBLIC_URL`, `CLOUDFLARE_TUNNEL_TOKEN`, `TWILIO_*`.
- **Tests.** `test/shares.integration.test.ts` (9 tests): gating, messages without names, hashed
  storage, page states and CSP, code throttle, cooldown, lock, session cap, ranged playback,
  timeline IP kept off the audit log, SMS, revoke, re-issue, origin check, expiry wipe, purge.
- **Not verified:** no real Cloudflare tunnel, Emailit send to an outside address, or Twilio text
  has been tried; the watch page has not been opened in a phone browser.
- **Appliance (Q74, v0.6.1).** The watch host is now an appliance `watch` surface: Recap's
  manifest declares it (target `vibe-recap-api:3001`, `VIBE_APP_SUBDOMAIN_WATCH`), the appliance
  renders its URL into `SHARE_PUBLIC_URL` through the new `@SURFACE_URL_WATCH@` marker
  (Vibe-Appliance `lib/enable-app.sh::_surface_urls_json`), and Twilio comes from the
  appliance's Email & SMS settings. `src/watchListener.ts` is the watch-only listener both
  harnesses proxy to. Recap's `.appliance/vibe-recap.env.tmpl` and manifest had drifted behind
  the appliance's copies (SSO MFA line, commented Emailit key, `breakglassIdentifier`,
  `recreate`); both are level again. Not yet enabled on a real appliance.
- **Return / e-sign link (Q75, 2026-10-06).** A share may carry the URL where the client reviews
  and signs the return in the firm's other app; once verified, the watch page shows a button to it
  (label from `share_return_label`). Pasted on the share form or added/replaced/removed later
  (`PUT /api/jobs/:id/shares/:shareId/return-link`); re-issue keeps it. Stored wrapped
  (`return_url_wrapped`, plus `return_url_host` for the job page; migration 0011), wiped with the
  contact, audited by hostname only. Test added to `shares.integration.test.ts`. Not yet tried
  with a real link from the e-sign app.

## Vibe Auth client 1.0.28 (2026-12-06)

`@kisaesdevlab/vibe-auth` 1.0.5 → 1.0.28 (api and web; lockfile). What changed for Recap:

- **Login CSRF (1.0.28).** `/auth/oidc/start` sets `vibe_auth_login_<id>` (Path
  `/auth/oidc/callback`, HttpOnly, SameSite=Lax) and the callback refuses a browser without it
  (`browser_mismatch`). The package's Fastify plugin emits it beside the session adapter's
  `reply.setCookie`; Recap writes no engine response by hand. `loginCookieSecure` =
  `COOKIE_SECURE`. Consequence: start and callback must be on the address in
  `VIBE_OIDC_PUBLIC_URL` (LAN IP vs hostname is refused). `docs/sso.md`.
- **Test connection keeps the admin's session** (`rebindIdentity`, 1.0.21; Q76).
- **1.0.6:** adapter typed `SessionAdapter<FastifyRequest, FastifyReply>` (the casts are gone);
  `countOtherActiveAdmins` and `setRole` → `false` for the last-admin floor; `verifyLocalPassword`
  (`breakglass verify`) and the CLI's `breakglassCheck` (locked, forced change) so the Vibe
  Appliance can prove break-glass before `oidc_only`. Recap states its own role map, so
  `defaultRoleMapFor` no longer guessing changes nothing.
- **Free with the bump:** `return_to` refuses control characters and backslashes (1.0.27); env
  wins over the settings page for client ID and mode when the appliance sets them (1.0.23/24);
  zod 4 throughout (the package's private zod 3 copy is gone).
- **Not used:** step-up (`markStepUp`), `requireResolvedRole` (off by decision).
- **Tests.** `sso.integration.test.ts`: the sign-in cookie end to end (attributes, required,
  cleared beside `recap_sid`), a callback in another browser refused, `Secure` following
  `COOKIE_SECURE`, Test connection with authentik's session replacement played by the fake
  provider (new `FakeUser.sid`), `breakglass verify`/`status`. Not yet run against real authentik.

## Deviations from the plan

- Phase 2: the "kill the worker mid-job, the rest continue" test is deferred to Phase 3 where the
  pipeline exists; Phase 2's pipeline stub marks every job failed at `ingest` by design.
- Phase 2: staging runs in the worker via a second queue (Q11) rather than in-process in the API.

## What the next phase should know

- Phase 3/4: `worker/recap/pipeline.py` is the orchestrator; steps live in `STEP_FUNCS` and later
  phases fill in `script/generate.py`, `verify/verify.py`, `render/{tts,slides,mux}.py` (imported
  lazily by the step functions). `replace_file()` is how a step stores an artifact. Form profiles
  extend `form-profiles/_base-1040.yaml`; regexes must be single-quoted in YAML. The generic profile
  is used for unknown software. `ctx.extraction` is the dict the script prompt and validator read.
- Phase 5: `worker/recap/validate.py` and `packages/shared/src/script.ts` must stay in step (same
  regexes, same 0.1-point percent tolerance). Golden scripts live in `tests/fixtures/scripts/` and
  double as the stub model's output in pipeline tests (`_client_for` is monkeypatched). The verifier
  reads only `recap.numbers`; `test_verify.py` greps its imports. Verification items carry
  `page` + `label`; the UI links to `/api/jobs/:id/source.pdf#page=N`.
- Phase 6: render steps are `render/tts.py` (Kokoro, per-sentence WAVs grouped per slide),
  `render/slides.py` (Jinja `templates/slides.html` -> Playwright PNG), `render/mux.py` (xfade +
  concat audio). Tests inject `fake_synth` and monkeypatch `tts.kokoro_synth`. On Windows the
  winget ffmpeg lives under `AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_*` and must be on
  PATH for the mux tests; they skip otherwise. `approvalCheck()` in `routes/review.ts` is the single
  source of approval rules; bulk approve calls it per job.
- Phase 9: settings values are
  written as jsonb (`'null'::jsonb` for null). Form profiles are read from `DATA_DIR/form-profiles`.

- Phase 1: `npm run test:services` starts a throwaway Postgres (55432) and Redis (56379) that the
  API integration tests use; they skip with a warning when those are unreachable. The worker venv
  lives at `worker/.venv` (gitignored). Login CSRF uses a per-session token returned by
  `/api/auth/me` and sent as `x-csrf-token`. Routes under `/api` require a session unless they set
  `config: { auth: false }`.
- Phase 2: `Storage` (Node) and `recap.storage.Storage` (Python) share the on-disk layout
  `blobs/<scope>/<id>.age` + `.key`; the API creates `keys/master.key` on first start and the worker
  waits for it. `FakeStager` in `apps/api/test/helpers.ts` stands in for the worker in API tests.
  Re-entry uses `jobs.resume_from`; `requeue()` in `routes/jobs.ts` is the one place that re-enqueues.
  The test databases run under compose project `recap-test` so the main stack never removes them.
