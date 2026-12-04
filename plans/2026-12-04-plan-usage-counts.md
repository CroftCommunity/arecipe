# Plan — usage counts in arecipe (tally, roadmap M5)

Date: 2026-12-04. Parent: `discovery/alpha/plans/2026-11-29-plan-usage-measurement-roadmap.md`
(M5; rules R5, R6, R11, R15, R16, R23; owner decisions O8, O12). Contract: croft-pwa
`docs/TALLY-CONTRACT.md` (version 2).
Status: Pass 2 complete (independent review folded in, 2026-12-04). One owner question open
(Q1, the list of what is counted). Nothing is built.

## Problem Statement

A cook opens arecipe and uses it. Today the app records nothing about that, so the owner
cannot say which screens are used, which features are dead, or how long a recipe takes to
appear on a phone. The owner wants those answers without learning anything about any one
cook, and wants every cook to be able to read exactly what is counted and what would be
sent.

The pieces exist elsewhere. croft-pwa ships a library (`croft-pwa/tally`) that counts on
the device, shows everything it holds, and sends totals with no identity. A receiver runs
at `tally.croft.ing` and publishes daily totals. croft-pwa's own site has used both since
2026-12-03. arecipe uses neither: it does not depend on the library, it has no page that
shows counts, and its documents say "no backend … no analytics warehouse", which stops
being true as written the day it sends a report.

## Approach

Actor narrative first. Alice opens a recipe. Her browser adds one to `page_recipe` for
today, in her browser's storage, and nothing else: not which recipe, not who she is. She
opens Settings, then "Usage data", and sees every counter with its plain-language
description, the exact next report, and a switch that turns sharing off. Until the last
phase of this plan no report leaves her device at all. After it, her browser posts today's
totals to the receiver, which adds them to arecipe's totals for the day and keeps no row
about the request.

The work, in order:

1. Take into the library the two things arecipe would otherwise copy from croft-pwa's site
   code (where a build's reports go; a storage name that keeps a preview's counts apart
   from the published site's).
2. Install the library in arecipe at a pinned commit; declare arecipe's registry as a typed
   module; publish it as `tally-registry.json`.
3. Count page views on every page entry.
4. Add the "Usage data" page, linked from Settings.
5. Count the declared features, the app's own timings, and the declared moves.
6. Make the account data wipe keep a "sharing off" choice.
7. Only then, and only after the Android run of M4: give the receiver arecipe's registry,
   turn sending on for the production build, and rewrite the "no backend" wording, in one
   change.

## Reasoning

- **Why the library and not the proof in `measure-proof/`.** Roadmap R5: one library in
  croft-pwa, consumed by pinned commit. The proof is a dated experiment (YAML plus a code
  generator, a different wire shape) and stays as the record.
- **Why a typed TS registry.** Roadmap decision: croft-pwa's trial showed a typed module
  removes the drift the proof's generator existed to catch. `tally.record('…')` with a name
  that is not declared fails `npm run typecheck` (the build itself does not typecheck), and
  the library refuses an undeclared name at run time as well.
- **Why phase 1 changes croft-pwa first.** `destinationFor` (console or receiver, with the
  sentence the page shows) and `readTallyEndpoint` (the build-time address check) live in
  croft-pwa's *site* code, not its library. arecipe and then fun need both. Copying them is
  registered debt under SHARED-CODE.md; moving them into the export is one change that
  serves three apps. The storage name is croft-pwa `TODO.md` § 4 (a PR preview shares the
  published site's stored counts): arecipe has the same layout
  (`arecipe.app/pr-preview/pr-N/` on the production origin), so it needs the fix before it
  counts anything. Rejected: an arecipe-only wrapper around `localStorage` that prefixes
  keys — it works, but it leaves croft-pwa's own defect open and gives fun a third version.
- **Why a preview never sends and never shares storage.** arecipe already classifies where
  it is running (`src/release/origin.ts` `classifyOrigin`: production, preview, loopback).
  Only `production` gets the receiver address and the published storage name. A preview or
  a local build counts under its own name and writes reports to the console. The receiver
  address is also given only to the main-branch deploy job in `ci.yml`, so a preview build
  does not contain it: two independent reasons, either one enough.
- **Why a separate page, not a section of Settings.** The panel is long (every counter,
  the next report, recent local events). Settings already has ten sections. The roadmap's
  wiring test names the path "Settings → Usage data".
- **Why the page path is the path only.** The library keeps a local, never-sent list of
  recent events with the page each happened on. Recipe addresses carry the author's
  identifier in the query (`recipe.html?u=at://did…`). arecipe passes `location.pathname`,
  never the query, so even the local list holds no recipe or author.
- **Why the wipe keeps "sharing off".** "Delete my arecipe data" clears all of
  `localStorage`. Sharing is on by default (R11), so a wipe would silently turn sharing
  back on for a cook who had turned it off. The counts go; the refusal stays.
- **Why sending is the last phase and waits for the Android run.** Owner decision O8:
  croft-pwa first, and arecipe sends only after M4 is observed there. The desktop half of
  M4 was observed on 2026-12-04; the run on the registered Android phone is still owed, and
  arecipe is used mostly on phones. R23 puts the wording change in the same change that
  turns sending on.
- **Why the receiver's copy of the registry is converged before the site deploys.** The
  receiver drops names it has not been given (FEATURE.md rule, learned in increment 1.4).

Alternatives considered and rejected: counting in the service worker (it cannot see
`sessionStorage`, and the library's ledger is written for a page); a per-recipe counter
(it identifies what a small group cooks; R1 forbids names that carry content); declaring
all ninety possible moves (the contract's 512-name ceiling exists to make that impossible
by accident; the moves kept are the proof's list, minus the ones for a home page that no
longer exists).

## Verified Assumptions

| # | Claim | How verified | Date |
|---|---|---|---|
| V1 | The library exports what an app needs: `createTally`, `createSharing`, `renderPanel`, `watchPage`, `commonTimings`, `httpTransport`, `consoleTransport`, and `./tally/panel.css` | Read croft-pwa `src/tally/index.ts` and `package.json` `exports` at `239982e` | 2026-12-04 |
| V2 | `destinationFor` and `readTallyEndpoint` are site code, not exported | croft-pwa `src/tally-destination.ts`, `tools/tally-endpoint.mjs`; neither is under `src/tally/` | 2026-12-04 |
| V3 | arecipe resolves package `exports` | `tsconfig.json` `moduleResolution: "bundler"`; esbuild bundles page entries (`scripts/build.mjs`) | 2026-12-04 |
| V4 | A git-pinned croft-pwa installs in arecipe's CI | Roadmap D4: arecipe draft PR #113, `preview` job, "Run npm ci … added 202 packages" (2026-11-29). Not re-run today; D2 below re-runs it | 2026-11-29 |
| V5 | arecipe's CSP needs no change to post to the receiver | `scripts/build.mjs` `connect-src … https:` | 2026-12-04 |
| V6 | Style policy is `style-src 'self'`, so the panel's CSS must be a file | `scripts/build.mjs` `cspFor`; croft-pwa concatenates `panel.css` into its stylesheet (`build.mjs:137`) | 2026-12-04 |
| V7 | `panel.css` reads two custom properties arecipe does not define | `grep -o 'var(--[a-z0-9-]*' croft-pwa/src/tally/panel.css` → `--border`, `--font-mono`; `grep -c` of each in arecipe `styles.css` → 0 | 2026-12-04 |
| V8 | PR previews are served from the production origin | `.github/workflows/preview.yml` (`https://arecipe.app/pr-preview/pr-<N>/`); `src/release/origin.ts` | 2026-12-04 |
| V9 | The page list is the `PAGES` and `HTML` maps in the build: 15 bundles, 16 HTML files (`plan.html` shares the meals bundle); `friends.html` and `calendar-setup.html` carry no page bundle | `scripts/build.mjs` | 2026-12-04 |
| V10 | The precache list takes HTML files from the `HTML` map, so a new mapped page is precached without a second edit | `scripts/build.mjs` `...Object.keys(HTML)` | 2026-12-04 |
| V11 | Three e2e files list pages by hand | `tests/e2e/a11y.spec.ts:20`, `mobile-fit.spec.ts:57`, `csp.spec.ts:32` | 2026-12-04 |
| V12 | The local wipe clears all of `localStorage` | `src/account/wipe.ts` `wipeLocalData`: `storage.clear()` | 2026-12-04 |
| V13 | The receiver answers any origin with `Access-Control-Allow-Origin: *` and checks the report's origin against the registry's `origins` | croft-stack `relay/source/crates/croft-tally/src/http.rs`; contract § 3 | 2026-12-04 |
| V14 | croft-pwa does not itself serve `tally-registry.json`, though contract § 3 says each app does | `grep -rn tally-registry.json` over croft-pwa build files → only type comments | 2026-12-04 |
| V15 | `security / deps` is red on arecipe main from advisories that predate this work | `CroftC/.claude/CLAUDE.md` current focus; arecipe `TODO.md` pointer | 2026-11-30 |
| V16 | The unit runner excludes `measure-proof/**`, so a new `src/tally/` directory is not confused with the proof | `vitest.config.ts` | 2026-12-04 |
| V17 | Base commits | arecipe `origin/main` `efec756`; croft-pwa `origin/main` `239982e`; croft-stack `origin/main` `7479d6a` at review time (re-read before phase 7; the worktree's old branch is not the base) | 2026-12-04 |
| V18 | The library's recording methods are `record`, `arrive`, `time`, `timer`; moves need a `session` storage port; nothing is sent until `tally.start(document)` | croft-pwa `src/tally/tally.ts:115-127`, `:73-77`, `:483` at `239982e` (Pass 2) | 2026-12-04 |
| V19 | Every stored key is built in two places: `tally.ts:185-190` (`counts`, `sends`, `day`, and `previous` in the tab's storage) and `sharing.ts:47` (`sharing`); the web lock is `tally:<app>` (`tally.ts:293`). The panel and the ledger touch no storage | Pass 2 | 2026-12-04 |
| V20 | croft-pwa's gated e2e builds have no receiver and hard-code the unnamed keys in seven places | `docs/TELEMETRY.md:116`; `tests/e2e/metrics.spec.ts`, `tally-kinds.spec.ts` | 2026-12-04 |
| V21 | arecipe's design tokens are `--line` and `--mono` | `styles.css:25,30` | 2026-12-04 |
| V22 | Every arecipe identifier in an address is in the query, never the path or hash | Pass 2: `u`, `by`, `did`, `draft`, `edit`, `mealplan`, `user`, `key`; `history.replaceState` writes the query only | 2026-12-04 |

## Phases

### Phase 0: Discovery

- [ ] **D1: Where exactly is each feature triggered, and does each declared move have a
  link?** Probe: read the handlers for search
  and filter (`src/pages/browse.ts`, `browse-state.ts`), cook focus, share
  (`src/share/button.ts`), add-to-plan, timer start (`src/timers/`), editor save, guide jump
  (`src/guide/`), theme switch (`src/theme.ts`). Success: one named function and file per
  feature in Q1's list, and for each, whether one user action can fire it more than once
  (search fires per keystroke: count once per page view, or on submit?). Disposition:
  findings into this plan; no code.
- [ ] **D2: Does the pinned install pass arecipe's own gate and CI?** Probe: on the feature
  branch, `npm install github:CroftCommunity/croft-pwa#<phase-1 commit>`, then
  `npm run lint && npm run typecheck && npm run build`; read the lockfile entry; push and
  read the PR's `ci` and `security / deps` jobs. Success: green `npm ci` in CI; the
  dependency gate reports croft-pwa as first-party; the bundle-size effect on the precache
  (a page entry must stay under the 150 KB heavy-chunk line) written down as a number.
  Disposition: promote (it is phase 2's first commit).
- [x] **D3: When is each timed page "shown"?** Answered by Pass 2's reading; each fires at
  most once per page view (the library's `timer()` stop is once-only):
  - `recipe.ts`: after `paintVersion(…)` in `main` (line 704), cache or network. The error
    path and a missing address are not timed.
  - `browse.ts`: the first `renderCurrent` (line 262) that has at least one entry; needs a
    once-guard, because the same function runs on every later update. A restored last
    search makes the first result a search result; that is still "first result".
  - `cookbook.ts`: the first `renderFeedView`, at either call site (line 625 from cache,
    680 cold). An empty cookbook and both redirects are not timed.
  - `mine.ts`: when the first `renderDrafts()` (line 120) resolves. This page is now
    "Alchemy", the drafts workspace; the disclosure says drafts, not "my recipes".
  - `meals.ts`: four routes. `time_meals_load` times the published-plans route of
    `meals.html` only (the `mountShell` at line 778); the builder and the shared-plan and
    edit routes are not timed.
  Re-read the line numbers at execution; they are from `efec756`.
- [ ] **D4: Does the panel read correctly in arecipe's two themes at 320px?** Probe: a
  scratch page mounting `renderPanel` with arecipe's stylesheet plus `panel.css`, in light
  and dark, at 320 and 390 px; axe on it. Success: no contrast or overflow finding, and the
  values to give `--border` and `--font-mono`. Disposition: throwaway.

**Done when:** D1–D4 are written into Verified Assumptions and phases 4–5 name functions,
not directories.

### Phase 1: The library carries what every app needs (croft-pwa)

**Goal:** an app can ask the library where a build's reports go and can keep a build's
counts under their own name, without copying croft-pwa's site code. Two commits, 1a then 1b;
1a is a pure move and 1b carries the risk.

- **1a. Destination and the address check move into the library.** `destinationFor` goes to
  `src/tally/destination.ts` and is exported from `croft-pwa/tally`. `readTallyEndpoint`
  becomes a file the library build emits, under its own export `croft-pwa/tally/build`
  (a build script cannot import the browser entry cheaply, and the function is pure), with
  its typing. The site imports both from the library. Write-set: `src/tally/destination.ts`
  (new), `src/tally/build.ts` (new, from `tools/tally-endpoint.mjs`), `src/tally/index.ts`,
  `package.json` `exports`, `tsconfig.lib.json` if the new file is not already covered,
  `src/tally-destination.ts` and `tools/tally-endpoint.mjs` (removed), `src/tally-app.ts`,
  `build.mjs`, the two unit tests (moved), `tests/unit/tally-export.test.ts` (the new export
  resolves from the built `lib/`).
- **1b. A storage name.** One option on `createTally` and `createSharing` (default: none,
  today's keys). With a name, all five keys (`counts`, `sends`, `day`, `sharing`, and
  `previous` in the tab's storage) and the web lock carry it. croft-pwa's site sets it for
  a build with no receiver. Tests, each seen failing first: two instances on one storage,
  one named — a count, a sharing choice, a remembered page and a clear in each, and neither
  sees the other's; the key names and the lock name of an unnamed instance are exactly
  today's (a literal list). e2e: the existing specs' seven key literals change to the
  no-receiver name, because the gate's build has no receiver (V20); a new spec builds a
  second copy **with** a receiver address (the suite's fake receiver) beside the first on
  one origin, visits both, and asserts the receiver build's report carries only its own
  count and its keys are today's unnamed ones. That spec is the only gated test of a build
  shaped like the published one. Write-set: `src/tally/tally.ts`, `src/tally/sharing.ts`,
  `src/tally-app.ts`, unit tests, `tests/e2e/metrics.spec.ts`, `tests/e2e/tally-kinds.spec.ts`,
  the new spec, `playwright.config.ts` (the second build), `docs/TELEMETRY.md` (line 116's
  sentence stops being true), `docs/TALLY-CONTRACT.md` § 5, `CHANGELOG.md`, `TODO.md` (§ 4
  closed; a new item: the site does not serve its own `tally-registry.json`, V14).

**Done when:** a visitor to the published site keeps the counts and choice they had (the
unnamed keys are pinned by a unit literal list and by the new e2e), and a no-receiver
build's counts, choice and remembered page are invisible to a receiver build on the same
origin. `npm run test` in croft-pwa. Mutation run over the changed library files;
survivors classed.
**Validation:** moderate — the gate, plus the deployed site checked once after the merge
(a visit from a profile that already holds pending counts still posts them and is
accepted).
**Depends on:** nothing. **Risk:** the published site's stored keys must not change, or
every visitor's pending counts and sharing choice are orphaned.
**Accepted, recorded:** a tab that goes published site → preview → published site: the
published site's remembered page is stale by one hop. arecipe closes this for itself in
phase 3 (a visit from a preview address is not a move); croft-pwa's site gets the same
line in 1b.

### Phase 2: arecipe installs the library and declares its registry

**Goal:** arecipe's build contains the library, and what arecipe counts is one typed
module, published.

- `package.json`, `package-lock.json` (one unit): `croft-pwa` at phase 1's commit.
- `src/tally/registry.ts` (new): `REGISTRY` — app `arecipe`, origins
  `['https://arecipe.app']`, grain `day`, the metrics Q1 settles.
- `scripts/build.mjs`: write `dist/tally-registry.json` from the module. It is in the
  release manifest (the manifest walks `dist`); it is deliberately **not** precached (the
  precache is a hand list, and the file is for the public and the receiver, not the app).
  A unit test that the JSON equals the module.
- Unit test, the roadmap's wiring test half, written for arecipe's code shape (croft-pwa
  has no such scan to copy): for every declared **page, feature and app timing**, its name
  appears as a quoted literal somewhere in `src/` outside `registry.ts`; and every quoted
  literal in `src/` that looks like a counter name (`page_…`, `feat_…`, `time_…`) is
  declared. A scan for the literal, not for call syntax, so `meals.ts` choosing between
  `'page_meals'` and `'page_plan'` and a name passed through a helper both count. The test
  carries a "not yet recorded" list, full at this commit and required to be exactly the
  set of unrecorded names, so it is green at every commit and must shrink to empty by the
  end of phase 5. The three common timings, the region and the moves never appear in app
  source (the library names them); each is covered by a named e2e in phase 5 instead, and
  the test says so in a comment.

**Done when:** `dist/tally-registry.json` holds the registry, `npm run typecheck` fails on
an undeclared name (tried once by hand and recorded), and `npm run test` is green.
**Depends on:** phase 1, D2. Lands in the same PR as phases 3–6; never alone on main.

### Phase 3: Page views

**Goal:** opening any page adds one to that page's counter, on the device only.

- `src/tally/app.ts` (new): the one instance, as croft-pwa's `src/tally-app.ts`:
  a `localStorage` port and a `sessionStorage` port (`session` — without it no move is ever
  counted); `createSharing({ app, storage, … })` with `sharing: sharing.on`;
  `createTally({ registry, storage, session, transport, sharing, page })` with
  `page: () => location.pathname`; `tally.start(document)` (without it nothing is ever
  sent). Storage name and destination come from `classifyOrigin` and the build's address
  (none yet: every build writes to the console). `pageView(name)` uses `watchPage` with the
  move scope set to the directory the app is served from, and treats a visit from an
  address containing `/pr-preview/` as not a move when the page itself is not a preview.
- Each page entry in `src/pages/` calls `pageView('page_…')` once: 15 entries, one line
  each (`meals.ts` picks `page_meals` or `page_plan` from the path as it already routes).
  Under the size rule this is one atomic unit — the same line in each entry, pinned by
  phase 2's test, which fails if any is missing.
- **Where the line goes:** after a page's own redirects. A view that bounces (an anonymous
  visitor sent from Cookbook to Browse, a stale session sent to sign-in) is not counted on
  the page it never showed. `signin.html` loads twice in one sign-in (the return from the
  provider); both are counted, and the disclosure says "opened", which is true.
- Unit tests for `app.ts`'s choice: production → unnamed keys; preview and loopback → the
  separate name and the console; never the receiver without both the address and
  `production`.

**Done when:** an e2e opens a recipe and reads one `page_recipe` from the stored counts
under the loopback name (the suite runs on loopback, so that is the name it can see); a
bounced Cookbook visit counts Browse and not Cookbook. `npm run test`.
**Depends on:** phase 2. **Never lands without phase 4:** counting with no page to read it
on and no switch is exactly what this design forbids.

### Phase 4: The "Usage data" page

**Goal:** a cook can read everything counted, the exact next report, and turn sharing off.

- `usage.html` (new), `src/pages/usage.ts` (new): `renderPanel` mounted in arecipe's shell,
  with arecipe's button and section classes; counts `page_usage`.
- `scripts/build.mjs`: `usage` in `PAGES` and `HTML`; `panel.css` joined to the stylesheet.
- `styles.css`: `--border` and `--font-mono` defined from arecipe's own `--line` and `--mono`
  (V21), in both themes; checked by D4.
- `src/pages/settings.ts`: a "Usage data" section with one sentence and the link.
- Tests: the roadmap's wiring e2e (open a recipe, Settings → Usage data, `page_recipe` at 1
  with its disclosure and in the next-report preview); sharing off shows "nothing will be
  sent" and survives a reload; `usage.html` added to `a11y.spec.ts`, `mobile-fit.spec.ts`,
  `csp.spec.ts`; offline: the page opens with the network off.
- `src/pages/user-guide-view.ts`: one guide entry saying where the page is and what it
  shows (the guide's "no server of its own" sentence is true until phase 7 and is left).

**Done when:** on a phone-width screen the page shows live local counts and the next
report, in both themes, and the gate is green. Checked by hand at 320–390 px on the built
app, and on a PR preview.
**Depends on:** phase 3, D4. **Commit carries a `Changelog(added):` trailer.** Commits:
the page and build (`usage.html`, `usage.ts`, `build.mjs`), then styles and the Settings
link, then the test lists and documents.

### Phase 5: Features, timings and moves

**Goal:** the registry's remaining names are recorded where they happen.

- **5a. Features** at D1's functions, each with a unit or e2e test that the action moves
  the counter once.
- **5b. Timings:** `commonTimings(tally, window)` in `app.ts` (load, first paint, largest
  paint, as on croft-pwa), and one `tally.time(name, performance.now())` at D3's point on
  each timed page. e2e needs the same quieting croft-pwa's suite uses for the common
  timings, so page-count assertions stay exact.
- **5c. Moves:** declared in the registry only; `watchPage` already counts a declared pair.
  One e2e per declared move that follows the real link and reads the counter (the phase 2
  scan cannot see moves, so this is their only proof); a reload and a back step count none.
  A pair with no link in the app is not declared: Pass 2 found the timers page has no link
  to a recipe, so `nav_timers__to__recipe` is out of Q1's list.
- e2e for what the library names itself: the three common timings land in a bucket, and the
  region counts once in a day.

**Done when:** phase 2's declared-equals-recorded test is fully green, and the Usage data
page shows each kind after the matching action. `npm run test`. Mutation run over
`src/tally/`; survivors classed.
**Depends on:** phase 4, D1, D3. Each sub-phase is its own commit and at most three source
files plus tests; a feature whose handler sits in a fourth file moves to its own commit.

### Phase 6: The wipe keeps "sharing off"; repo documents

- `src/account/wipe.ts`: read the sharing choice before `storage.clear()` and write an
  "off" back after. `LocalWipeDeps.storage` is `Pick<Storage, 'clear'>` today and widens to
  read and write; `tests/unit/account/wipe.spec.ts` changes with it. Test first: wipe with sharing off → still off, counts gone; wipe with
  sharing on or unset → nothing kept.
- `CLAUDE.md` (a "Usage counts" section: the registry is the one place a counter is
  declared; the receiver's copy goes first), `measure-proof/README.md` (pointer to the
  library; the proof is the record), `docs/SECURITY.md` (what the page can send and where),
  `TODO.md`.
- CroftC `.claude/SHARED-CODE.md`: arecipe → croft-pwa as a pinned consumer (a CroftC PR).
  Commits: the wipe and its test; then the documents.

**Done when:** the gate is green and the workspace audit is clean.
**Depends on:** phase 4.

### Phase 7: Sending on (owner-gated, after the M4 Android run)

**Goal:** the production site posts its totals; nothing else does.

1. croft-stack, branched from its `origin/main` as read that day:
   `tally/deploy/registries/arecipe.json` (the module's JSON), the deploy test's pinned
   list (`tally_deploy.rs`), changelog, a `TODO.md` line that the file is a copy of
   arecipe's module (as the croft-pwa one is), and the copy registered in CroftC
   `.claude/SHARED-CODE.md`. Converge: **ask first and show the dry run** (a tenant
   change restarts every tenant until that TODO is done). Read back the registry's hash on
   the host.
2. arecipe, one PR: `TALLY_ENDPOINT` in the `ci.yml` main deploy job only; the build
   defines it (checked by `readTallyEndpoint` from `croft-pwa/tally/build`); `app.ts` uses
   it only on `production`. A `Changelog(changed):` trailer. And the R23 wording, whose
   exact words are the owner's to approve in that PR (Q2). The rule for each place: a
   blanket claim that arecipe has no backend, no server or no analytics is rewritten to
   what is true (no accounts of its own, no user database, no personal data; anonymous
   usage counts a cook can read in full and turn off, sent to a receiver that keeps
   totals only); a sentence about one consequence that stays true is left and listed.
   - **Rewritten:** `docs/PHILOSOPHY.md:17,56,113`; `README.md:4,64`; `llms.txt:4`;
     `agents.md:4`; `package.json` description; `manifest.webmanifest:4` (shipped in the
     installed app); `docs/sources/arecipe-spec.md:81`; `docs/STACK.md` (five places: 7,
     17, 146, 212, 217); `docs/SECURITY.md:9,47`; `CLAUDE.md:5,11-12`;
     `src/pages/settings.ts:388` (the About sentence); `src/pages/user-guide-view.ts:70`
     and `:257`, with `tests/unit/pages/user-guide-view.spec.ts:30`, which pins the first;
     `docs/sources/PWA-CHECK-EVALUATION.md:58`; CroftC `.claude/ARCHITECTURE.md:92` (in the
     CroftC PR).
   - **Left, still true as written:** `src/pages/timers.ts:95` (no background alarm);
     `docs/SECURITY.md:190` (no CSP report endpoint); `docs/D3-BROWSER-PAT-SECURITY.md`
     (the app cannot revoke a token for the user); `docs/DESIGN.md:231` (comments);
     `docs/sources/arecipe-spec.md:669,925` (push, indexer); `docs/BUILD-PLAN.md:25,177`
     (a dated build record).
   - **Checked at execution, not from here:** `arecipe_treatise` (the marketing page, a
     separate repo) for the same claim.
   Line numbers are from `efec756`; the list is re-grepped at execution and the Done-when
   grep's expected result is exactly the "left" list.
3. External-write tier: dry run (the preview build posts nothing: read its console and the
   network panel); one supervised visit to the deployed site from a clean profile with
   read-back (`tally show` on the host lists arecipe's names, nothing dropped); then leave
   it on. The next night's publication carries `arecipe.json`.

**Done when:** a real visit to `arecipe.app` moves a number in `show`; with sharing off no
request is made; a preview makes none; a grep of arecipe's documents for the old phrases
finds only the "left" list.
**Known limit:** arecipe's e2e runs on loopback, so the production branch of `app.ts`
(unnamed keys plus the receiver) is proven by unit tests and by the supervised visit, never
by the gate. Said in `docs/SECURITY.md` in this phase.
**Depends on:** phases 1–6; the M4 Android run on croft-pwa (parent plan); the owner's word
on the converge and on the wording.

## Delivery shape

- **PRs:** croft-pwa one (phase 1). arecipe three: this plan; phases 2–6 as one feature PR
  with a commit per phase (a preview is deployed for it — the page is a visible surface);
  phase 7. croft-stack one (the registry copy). CroftC one (register row). discovery one
  (roadmap log), at the end.
- **Merge order:** croft-pwa phase 1 → arecipe feature PR → croft-stack registry and
  converge → arecipe phase 7.
- **Gates:** croft-pwa `npm run test`; arecipe `npm run test` (Node 22 from `.nvmrc`, by
  fnm); croft-stack `make check` plus cargo with the 1.94.1 toolchain. arecipe's
  `security / deps` is already red on main (V15) and is not this plan's to fix; the plan's
  own check there is that croft-pwa is not among the findings.
- **Saved preferences used:** merge at will within this feature (owner, 2026-11-30);
  landing by PR with a merge commit; converges asked each time with the dry run; a claim
  file before landing on arecipe or croft-pwa main and before any host action.
- **Manual steps:** the converge (phase 7); dispatching `preview.yml` for the feature PR
  and removing the preview after merge (arecipe `CLAUDE.md` § Previews).
- **Calendar:** phase 7 waits on the Android run. Nothing else waits on anything.

## Concurrency Map

All phases sequential: each reads what the one before wrote (the library commit, then the
registry, then the instance, then the page). Phase 6's CroftC row is independent but small
enough not to be worth a parallel set.

## Documentation Impact

Reverse search run 2026-12-04 in arecipe (excluding `node_modules`, `dist`,
`measure-proof`): `usage.html` 0 files, `Usage data` 0, `TALLY_ENDPOINT` 0,
`tally-registry.json` 0; `tally` 17 files, all the letters inside other words ("totally",
"digitally") or unrelated; `croft-pwa` 14 files, all about the shared sign-in provider
list, CI, or design references — none about measurement.

| Document | Change | Phase |
|---|---|---|
| croft-pwa `docs/TALLY-CONTRACT.md` § 5, `CHANGELOG.md`, `TODO.md` § 4 | storage name; exported destination; TODO closed | 1 |
| arecipe `README.md` (page list), `docs/DESIGN.md` (page list) | `usage.html` added | 4 |
| arecipe `src/pages/user-guide-view.ts` | where the page is | 4 |
| arecipe `CLAUDE.md`, `measure-proof/README.md`, `docs/SECURITY.md`, `TODO.md` | as phase 6 says | 6 |
| CroftC `.claude/SHARED-CODE.md` | consumer row | 6 |
| arecipe "no backend … no analytics warehouse" wording (ten places, listed in phase 7) | R23 | 7 |
| croft-stack `CHANGELOG.md`, a `sessions/` record of the converge | registry copy | 7 |
| discovery roadmap log; CroftC `.claude/CLAUDE.md` focus line | M5 done | 7 |

`docs/sources/*` other than `arecipe-spec.md` are dated research papers that describe the
design as it was assessed; they are not rewritten (recorded as deliberate).

## Open Questions

| # | Question | Recommendation | Tag |
|---|---|---|---|
| Q1 | What does arecipe count? | The list below | PHASE-GATED (before phase 2) |
| Q2 | The exact replacement for "no backend … no analytics warehouse" | Drafted in the phase 7 PR for the owner to edit | PHASE-GATED (phase 7) |

**Q1, the recommended list** (96 wire names of the 512 allowed):

1. **Pages, 17:** browse, mine, cookbook, meals, plan, archive, reference, timers,
   settings, account, recipe, dish, editor, signin, guide, changelog, usage. Never which
   recipe, cookbook or cook.
2. **Features, 9:** search used; a browse filter applied; cook mode started; a share link
   made; a recipe added to the meal plan; a timer started; a recipe saved in the editor; a
   guide section opened; the theme switched. (The proof's tenth, "a recipe opened from a
   list", is dropped: the page count and the moves already say it.)
3. **Timings, 8:** the three every Croft app gets (page load, first paint, largest paint)
   and five of arecipe's own — time until the first browse result, and until a recipe, a
   cookbook, the published meal plans and the drafts workspace ("Alchemy") are shown. Each
   is a count in one of seven coarse buckets.
4. **Region, 1:** one count a day for the broad region of the browser's time zone.
5. **Moves, 8:** browse → recipe, browse → cookbook, recipe → timers, recipe → plan,
   recipe → browse, cookbook → recipe, plan → recipe, meals → recipe. (Changed in Pass 2:
   timers → recipe is dropped, because the timers page has no link to a recipe; the proof's
   "meals" was the planner, which is now `plan.html`, so the recipe ↔ planner pair names
   `plan`. D1 confirms each pair has a real link; a pair without one is dropped.)

## Decided by the agent, for the owner to override

6. Sending waits for the Android run of M4, per O8 as written; phases 1–6 do not wait.
7. The library takes `destinationFor`, the address check and a storage name (phase 1),
   because the alternative is a copy in arecipe and another in fun.
8. A preview or local build counts under its own storage name and never sends.
9. The data wipe keeps a "sharing off" choice and nothing else of tally's.
10. A separate `usage.html`, linked from Settings, titled "Usage data".
11. The local event list records the page path without its query.
12. `friends.html` and `calendar-setup.html` are not counted: they run no script.
13. The proof's metric names are kept where the thing still exists and still means the
    same (`time_recipe_load`, not a new name). Where a page has split or been renamed since
    (the planner is `plan`; "mine" is the drafts workspace), the registry follows the app,
    and the disclosure says what the page is today.
14. croft-pwa not serving its own `tally-registry.json` (V14) is filed in croft-pwa
    `TODO.md` in phase 1, not fixed here.
15. A page view that redirects away is not counted; both loads of the sign-in page are.
16. `time_meals_load` times the published-plans route only; the builder is not timed.
17. `tally-registry.json` is published but not precached.

## Review Log

### Pass 1: Gap-analysis step — 2026-12-04

Context note: run in the session that drafted the plan (not a fresh context).
Reverse search terms: `usage.html`, `Usage data`, `tally`, `TALLY_ENDPOINT`,
`tally-registry.json`, `croft-pwa`, in arecipe (all file types, less `node_modules`, `dist`,
`measure-proof`): 0, 0, 17, 0, 0, 14 files; `croft-pwa/tally` and `TALLY_ENDPOINT` in fun
and forage: 0. Base: arecipe `origin/main` `efec756`; croft-pwa `origin/main` `239982e`.

**Found:**
- The proof's list names a home page and a browse page; today `index.html` *is* browse.
  Q1's list uses the real page map (V9) and drops the two home timings and three home moves.
- PR previews share the production origin (V8): without a separate storage name a
  reviewer's preview visits would be sent by the production site. Phase 1b added, and the
  origin-class rule in phase 3.
- The wipe clears the sharing choice (V12). Phase 6 added.
- The panel's stylesheet needs two custom properties arecipe lacks (V7). D4 and phase 4.
- Three e2e page lists are hand-kept (V11); the precache list is not (V10).
- The "no backend" wording is in more places than R23 lists: also `agents.md`,
  `package.json`, `docs/STACK.md`, `src/pages/settings.ts:388`,
  `src/pages/user-guide-view.ts:70` and the test that pins it
  (`tests/unit/pages/user-guide-view.spec.ts:30`). All listed in phase 7.
- croft-pwa does not publish its own registry JSON (V14). Filed, item 14.
- Value domains: metric `type` is one of page, feature, timing, region, move (contract
  § 2); every name in Q1 fits `NAME_RE` and a move's two ends are declared page ids.

**Neighbours:** no open PR in arecipe or croft-pwa; worktrees `drystone-apply` (async
messaging, other repos) and `wbsync/arecipe` (detached corpus state, never touched); one
claim file, this session's (the forced publish). No reserved version collides: the library
is pinned by commit, and no `tally-v*` tag exists.

**Concurrency:** no changes — sequential confirmed.

**Changed:** phases 1b and 6 added; Q1 list rebuilt from the page map; phase 7's wording
list extended.

**Confirmed:** the library's exports (V1), CSP (V5), the install route (V4, to be re-run
as D2), the receiver's origin check (V13).

**Hedges turned into probes:** feature call sites (D1), the "shown" point per page (D3),
bundle size against the precache line (D2), the panel in two themes (D4).

### Pass 2: Independent review — 2026-12-04

One reviewer in a fresh context (a subagent that read only the plan and the repos),
read-only. Thirteen findings, all folded in; none left unanswered.

**Blockers, fixed in the text:**
- Phase 1's "e2e suite unchanged" contradicted 1b: the gate's build has no receiver, so its
  seven key literals must change, and no gated test ran a build shaped like the published
  one. 1b now adds a second, receiver-addressed build and names the changed files (V20).
- Phase 2's scan had no precedent in croft-pwa and could not go green: 59 of the 96 wire
  names never appear in app source, and a red test fails the gate. Respecified as a literal
  scan over page, feature and app-timing names with a shrinking "not yet recorded" list;
  library-named counters are covered by named e2e. "The build fails" corrected to
  "typecheck fails".

**Should-fix, fixed:** the method is `record`, not `count`, and `app.ts` needs `session`,
`start` and the sharing instance (V18); 1b isolates all five keys and the lock (V19) and
the stale remembered page across a preview is closed app-side; the export's packaging is
in 1a's write-set; two moves did not match the app (Q1 item 5); D3 answered page by page;
phase 7's wording list grew from ten places to about twenty-five lines, each with a
disposition; phases split into commits against the three-file rule, with phase 3 an
explicit atomic unit; `styles.css` and the wipe's widened type added.

**Notes, recorded:** the registry JSON is not precached; bounced views; the e2e cannot
reach the production branch; the receiver's registry file is a registered copy; croft-stack
base is `origin/main`.

**Held up:** counter names cannot carry content (declared names only, refused at run time
too); every identifier in an arecipe address is in the query (V22); the POST carries no
referrer and no credentials; fourteen Verified Assumption rows spot-checked; Q1's
arithmetic.

**Not verified by the reviewer, still owed:** D1, D2, D4 (need a run); the Android run of
M4; `arecipe_treatise`'s wording.

## Next pass

Paste: `/phase-plan pass3 /Users/cpettet/git/chasemp/CroftC/worktrees/usage-measurement/arecipe/plans/2026-12-04-plan-usage-counts.md`

- Worktree `CroftC/worktrees/usage-measurement/arecipe`, branch
  `claude/usage-measurement-arecipe`. Base `efec756`; re-check with
  `git fetch && git log -1 origin/main`. croft-pwa base `239982e`.
- Pass file: `~/.claude/coding-agents/skills/phase-plan/pass3.md` (the Skill tool does not
  list phase-plan; read the file).
- Locked: R5, R6, R11, R23, O8 from the parent plan; items 6–17 above unless overridden.
- Open: Q1 (walk before phase 2), Q2 (phase 7).
- Standing commit OK: merge at will within this feature (owner, 2026-11-30); converges
  asked each time.
- Attack first: phase 1b's second build in croft-pwa's Playwright setup (is it one config
  or two servers?); the literal scan's false positives (a `time_…` string that is not a
  counter); phase 5's size once D1 names the handlers.
- Deliverable: quality gates run on this file; then Phase 0 (D1, D2, D4) and phase 1.
