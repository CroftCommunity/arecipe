# Plan — usage counts in arecipe (tally, roadmap M5)

Date: 2026-12-04. Parent: `discovery/alpha/plans/2026-11-29-plan-usage-measurement-roadmap.md`
(M5; rules R5, R6, R11, R15, R16, R23; owner decisions O8, O12). Contract: croft-pwa
`docs/TALLY-CONTRACT.md` (version 2).
Status: phases 0–6 built (2026-12-07); see § Execution Log. Nothing is sent from any
build. Phase 7 (sending on) is not started and is gated on the owner: the Android check of
croft-pwa, the converge, and the wording (Q2).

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

- [x] **D1: Where exactly is each feature triggered, and does each declared move have a
  link?** Answered 2026-12-04 by reading (line numbers from `efec756`; re-read at execution):
  - Search: `onQueryChange`, `src/pages/browse.ts:393`. It fires after every 150 ms typing
    pause, not once per search, and there is no submit. Counted **once per page view**, the
    first time a non-empty query is applied.
  - Filter: `onFacetChange` (`browse.ts:383`, only when a box is checked) and
    `onPhotosToggle` (`browse.ts:376`, only when turned on). Cookbook has parallel copies
    (`cookbook.ts:413-432`), counted the same way under the same name.
  - Cook mode: `mountFocus`, `src/pages/recipe.ts:434`.
  - Share: the click handler in `renderShareButton`, `src/share/button.ts:73` (both callers).
    Counted at the top of the handler: "the share button was used", whether or not the
    system share sheet was then dismissed.
  - Added to the plan: two places in the builder, `src/pages/meals.ts:1786` (tap to place)
    and `:1814` (dropping a palette chip; not the move branch). Never `persist()`.
  - Timer started: `src/pages/timers.ts:180`, after the zero-length return.
  - Draft saved: `src/pages/editor.ts:254` (when the local save resolves). Published:
    `editor.ts:313` (after publish or update resolves). Two different actions, two names.
  - Guide section opened: `highlightFromHash`, `src/guide/question-box.ts:121`, on a hash
    change only — not the load of a deep link, which is an arrival.
  - Theme switched: the click listener in `initThemeToggle`, `src/theme.ts:68`. Never
    `apply()`, which runs on every load.
  - Moves: a move is any step from one page to another inside the app, by a link in the
    content or by the tab bar. Present: browse → recipe (cards), browse → cookbook (tab),
    recipe → timers (the timer strip in cook mode; a desktop tab), recipe → plan (tab),
    recipe → browse (tab, wordmark), cookbook → recipe (cards), meals → recipe
    (`meals.ts:884`, `:205`). Absent: plan → recipe (the builder has no recipe link) and
    timers → recipe; neither is declared. The signed-in bounce from `index.html` to the
    cookbook happens before any script counts, so it is not a move.
  - The wipe has no hermetic e2e route: the danger zone mounts only with a real session
    (`src/pages/account.ts:647`). Phase 6's wiring is therefore two unit tests that meet in
    the middle, stated there.
- [x] **D2: Does the pinned install pass arecipe's own gate and CI?** CI half answered
  2026-12-04 on the draft build PR (arecipe #116): `test` passed, so `npm ci` fetches the
  git-pinned package in CI; `security / deps` shows one blocking finding, the same one as
  on the plan-only PR (zod, GHSA-mrhx-c7xc-m3w5, already on main), and nothing about
  croft-pwa. Local half answered
  2026-12-04: `npm install github:CroftCommunity/croft-pwa#46fb28b` (the merge of croft-pwa
  #40) changes ten lines (one dependency, one lock entry, licence `AGPL-3.0-or-later`, no
  transitive packages); lint, typecheck and build pass with it present. The library and
  the panel bundle to about 37 KB before minifying (11 KB gzipped), far under the 150 KB
  line. CI half: read from the build branch's draft PR. Original text: Probe: on the feature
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
- [x] **D4: Does the panel read correctly in arecipe's two themes at 320px?** Answered
  2026-12-04 with a throwaway page (the library's panel, arecipe's built stylesheet plus
  `panel.css`), light and dark, 320 and 390 px: no element wider than the screen; buttons
  44 px or taller; axe reported only that the probe page itself had no top heading (the
  real page gets arecipe's shell, and `a11y.spec.ts` judges it in phase 4). Values: one
  rule, `.tally-panel { --border: var(--line); --font-mono: var(--mono); }`, covers both
  themes because `--line` already changes with the theme. Classes that fit:
  `settings-section` for a section, `button` and `button button--primary`, `muted` for a
  note. Seen, and left to the library: at 320 px the report preview wraps long counter
  names onto a second line. Probe deleted.

**Done when:** D1–D4 are written into Verified Assumptions and phases 4–5 name functions,
not directories. **Done 2026-12-04:** all four answered above; D1 changed Q1's list, which
is with the owner.

### Phase 1: The library carries what every app needs (croft-pwa) — ✅ SHIPPED and observed (croft-pwa #40, `46fb28b`)

**Observed 2026-12-04, 22:08Z** (deploy run 47433581307): a browser profile that had
counted pages under the old build (`239982e`) took the update, and the new build
(`46fb28b`) posted those waiting counts; the receiver answered 200, six added, nothing
dropped; the stored keys were the same unnamed five. The test visits added about thirty
counts to croft-pwa's totals for 4 December, under region `europe` (the probe pins a time
zone).

**Outcome, 2026-12-04** (commits `7741312`, `629deb2`, `d1e1ed9`, `aa90004` on
`claude/usage-measurement-library-shared`; gate 796 unit, 142 e2e). Deviations from the
text below, which is kept as planned:
- No separate `croft-pwa/tally/build` export. `readTallyEndpoint` is exported from
  `croft-pwa/tally` itself (`src/tally/endpoint.ts`); the entry already loads in plain
  Node, which an existing test pins, so a build script imports it from there.
- The option is `storageName` (1 to 32 lower-case letters, digits or hyphens; an empty or
  malformed name throws). `storagePrefix(app, name)` is exported; keys are
  `tally:<app>:<name>:…`. croft-pwa's no-receiver builds use the name `no-receiver`.
- The "visit from a preview is not a move" rule went into the library, not each app:
  `browserArrival` and `watchPage` take `except`, a list of addresses inside the scope that
  belong to another build. arecipe's `app.ts` passes its `/pr-preview/` directory there
  (phase 3), and does not hand-roll the check.
- The second build is `npm run build:receiver` (`BUILD_OUT=dist-receiver`), served at the
  root of port 4175 with the default build mounted under `/pr-preview/pr-1/`
  (`tools/serve.mjs` `MOUNT`). `tests/e2e/two-builds.spec.ts`, four tests.
- Found by removing the wiring: the first version of the "back from a preview" test passed
  with `except` removed, because going to an address by hand carries no referrer. It now
  arrives with one. Mutation testing added seven cases to the address check
  (`ftp://localhost`, a user name alone, a bare `?`) and removed two conditions the others
  covered. Remaining survivors in `browser.ts` are equivalent or older.


**Goal:** an app can ask the library where a build's reports go and can keep a build's
counts under their own name, without copying croft-pwa's site code. Two commits, 1a then 1b;
1a is a pure move and 1b carries the risk.

- **1a. Destination and the address check move into the library.** `destinationFor` goes to
  `src/tally/destination.ts` and is exported from `croft-pwa/tally`. `readTallyEndpoint`
  becomes a file the library build emits, under its own export `croft-pwa/tally/build`
  (a build script cannot import the browser entry cheaply, and the function is pure), with
  its typing. The site imports both from the library. Write-set: `src/tally/destination.ts`
  (new), `src/tally/build.ts` (new, from `tools/tally-endpoint.mjs`), `src/tally/index.ts`,
  `package.json` `exports` (`tsconfig.lib.json` already includes `src/tally`),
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
  the new spec, the e2e build step and `tools/serve.mjs` (the receiver-addressed build goes
  to a second output directory and is served under a sub-path of the same port, so the two
  builds share one origin), `playwright.config.ts`, `docs/TELEMETRY.md` (line 116's
  sentence stops being true), `docs/TALLY-CONTRACT.md` § 5, `CHANGELOG.md`, `TODO.md` (§ 4
  closed; a new item: the site does not serve its own `tally-registry.json`, V14).

**Done when:** a visitor to the published site keeps the counts and choice they had (the
unnamed keys are pinned by a unit literal list and by the new e2e), and a no-receiver
build's counts, choice and remembered page are invisible to a receiver build on the same
origin. `npm run test` in croft-pwa. Mutation run over the changed library files;
survivors classed.
**Checkpoint:** after 1a alone the gate is green and nothing behaves differently.
**Validation:** moderate — the gate, plus the deployed site checked once after the merge
(a visit from a profile that already holds pending counts still posts them and is
accepted).
**Depends on:** nothing. **Risk:** the published site's stored keys must not change, or
every visitor's pending counts and sharing choice are orphaned.
**Edges the tests name:** name absent, empty string (treated as absent, or refused — one
or the other, pinned), and present; a name that would break the key or lock syntax is
refused when the instance is made.
**Accepted, recorded:** a tab that goes published site → preview → published site: the
published site's remembered page is stale by one hop. arecipe closes this for itself in
phase 3 (a visit from a preview address is not a move); croft-pwa's site gets the same
line in 1b.

### Phase 2: arecipe installs the library and declares its registry — ✅ BUILT 2026-12-07 (see § Execution Log)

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

- Wiring e2e: the built app serves `/tally-registry.json`, and it parses to the app name,
  the origin and every declared name.
- The scan test is itself tried against the two failures it exists for, once by hand and
  recorded in the execution log: a quoted counter-shaped name that is not declared, and a
  declared page whose line is deleted. Each must turn it red.
- Documents, in this phase because the dependency appears here: `measure-proof/README.md`
  (a pointer to the library; the proof is the record) and CroftC `.claude/SHARED-CODE.md`
  (arecipe → croft-pwa as a pinned consumer; a CroftC PR).

**Done when:** `dist/tally-registry.json` holds the registry, `npm run typecheck` fails on
an undeclared name (tried once by hand and recorded), and `npm run test` is green.
**Validation:** light — the gate, and the PR's own CI run read (D2).
**Depends on:** phase 1, D2. Lands in the same PR as phases 3–6; never alone on main.

### Phase 3: Page views — ✅ BUILT 2026-12-07 (see § Execution Log)

**Goal:** opening any page adds one to that page's counter, on the device only.

- `src/tally/app.ts` (new): the one instance, as croft-pwa's `src/tally-app.ts`:
  a `localStorage` port and a `sessionStorage` port (`session` — without it no move is ever
  counted); `createSharing({ app, storage, … })` with `sharing: sharing.on`;
  `createTally({ registry, storage, session, transport, sharing, page })` with
  `page: () => location.pathname`; `tally.start(document)` (without it nothing is ever
  sent). Storage name and destination come from `classifyOrigin` and the build's address
  (none yet: every build writes to the console). `pageView(name)` uses `watchPage` with the
  move scope set to the directory the app is served from and `except` set to that
  directory's `pr-preview/` (the library's option, phase 1), so a visit from a preview is
  not a move on the published site.
- Each page entry in `src/pages/` calls `pageView('page_…')` once: 15 entries, one line
  each (`meals.ts` picks `page_meals` or `page_plan` from the path as it already routes).
  Under the size rule this is one atomic unit — the same line in each entry, pinned by
  phase 2's test, which fails if any is missing.
- **Where the line goes:** after a page's own redirects. A view that bounces (an anonymous
  visitor sent from Cookbook to Browse, a stale session sent to sign-in) is not counted on
  the page it never showed. `signin.html` loads twice in one sign-in (the return from the
  provider); both are counted, and the disclosure says "opened", which is true.
- Unit tests for `app.ts`'s choice, as a table of all six cases (three origin classes ×
  address present or absent): only production-with-address gets the receiver; only
  production gets the unnamed keys; every other case gets the separate name and the
  console. And the preview-referrer rule: from `/pr-preview/pr-7/recipe.html` to the
  production browse page counts no move; from production browse to production recipe does.
- Logging: `app.ts` passes arecipe's logger (`src/log.ts`) to the library and writes one
  `info` line per page, `tally` / `started`, with the origin class and the destination
  label, so "why did this build not send" is answerable from the console with `?debug=1`.
  No counter name or count is logged above `debug`.
- Documents, in this phase because counting starts here: `CLAUDE.md` ("Usage counts": the
  registry is the one place a counter is declared; the receiver's copy goes first) and
  `docs/SECURITY.md` (what is stored on the device, under which names).

**Done when:** an e2e opens a recipe and reads one `page_recipe` from the stored counts
under the loopback name (the suite runs on loopback, so that is the name it can see); a
bounced Cookbook visit counts Browse and not Cookbook. `npm run test`.
**Validation:** moderate — the gate; the console line read once on a local build.
**Depends on:** phase 2. **Never lands without phase 4:** counting with no page to read it
on and no switch is exactly what this design forbids.

### Phase 4: The "Usage data" page — ✅ BUILT 2026-12-07 (see § Execution Log)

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
**Validation:** moderate — the gate, by hand at 320–390 px, and the PR preview (which
must show the console as its destination and its own storage name).
**Depends on:** phase 3, D4. **Commit carries a `Changelog(added):` trailer.** Commits:
the page and build (`usage.html`, `usage.ts`, `build.mjs`), then styles and the Settings
link, then the test lists and documents.

### Phase 5: Features, timings and moves — ✅ BUILT 2026-12-07 (see § Execution Log)

**Goal:** the registry's remaining names are recorded where they happen.

- **5a. Features** at D1's functions, each with a test that the action moves the counter
  once. Three commits by file group: browse and cookbook (search, filter); recipe, share
  and timers (cook mode, share, timer); editor, meals, guide and theme (saved, published,
  added to plan, guide section, theme).
- **5b. Timings:** `commonTimings(tally, window)` in `app.ts` (load, first paint, largest
  paint, as on croft-pwa), and one `tally.time(name, performance.now())` at D3's point on
  each timed page. e2e needs the same quieting croft-pwa's suite uses for the common
  timings, so page-count assertions stay exact.
- **5c. Moves:** declared in the registry only; `watchPage` already counts a declared pair.
  One e2e per declared move that follows the real link and reads the counter (the phase 2
  scan cannot see moves, so this is their only proof); a reload and a back step count none.
  A pair with no link in the app is not declared: Pass 2 found the timers page has no link
  to a recipe, so `nav_timers__to__recipe` is out of Q1's list.
- Edges the tests name: the browse timing with no entries, then one, then more, counts
  exactly once; a recipe that fails to load counts no timing; a search of several
  keystrokes counts as D1's finding says, pinned at one and at two actions.
- e2e for what the library names itself: the three common timings land in a bucket, and the
  region counts once in a day.

**Done when:** phase 2's declared-equals-recorded test is fully green, and the Usage data
page shows each kind after the matching action. `npm run test`. Mutation run over
`src/tally/`; survivors classed.
**Validation:** moderate — the gate and the mutation run.
**Depends on:** phase 4, D1, D3. Each sub-phase is its own commit and at most three source
files plus tests; a feature whose handler sits in a fourth file moves to its own commit.

### Phase 6: The wipe keeps "sharing off" — ✅ BUILT 2026-12-07 (see § Execution Log)

- `src/account/wipe.ts`: read the sharing choice before `storage.clear()` and write an
  "off" back after. `LocalWipeDeps.storage` is `Pick<Storage, 'clear'>` today and widens to
  read and write; `tests/unit/account/wipe.spec.ts` changes with it. Test first, three
  cases: sharing off → still off and every other tally key gone; sharing on → nothing
  kept; never chosen → nothing kept (so the default still applies). The existing log line
  says whether a choice was kept.
- Wiring: no hermetic e2e can reach the wipe (D1). Instead: the existing unit test that the
  danger zone calls the local wipe stays; and the new wipe test writes its "off" with the
  **library's own** `createSharing(...).choose(false)` on a real DOM storage and reads it
  back with a fresh library instance, so the key's name and value come from the library,
  not from a literal in the test. Known limit, recorded: the end-to-end path is proven only
  by the `@live` account spec, which stops before the wipe.
- `TODO.md`: the items this plan leaves open.

**Done when:** the gate is green and the workspace audit is clean.
**Validation:** light — the gate.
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
   defines it (checked by `readTallyEndpoint` from `croft-pwa/tally`); `app.ts` uses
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
**Validation:** broad — the external-write tier above; done only when observed, with the
deploy run id and the time of the visit written into the execution log. **Rollback:** remove
the address from the deploy job and redeploy (the site stops sending; stored counts stay on
devices); what the receiver already holds for arecipe can be removed with `tally forget`.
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
| arecipe `measure-proof/README.md`; CroftC `.claude/SHARED-CODE.md` (consumer row) | the dependency | 2 |
| arecipe `CLAUDE.md`, `docs/SECURITY.md` | counting and what is stored | 3 |
| arecipe `TODO.md` | what is left open | 6 |
| arecipe "no backend … no analytics warehouse" wording (ten places, listed in phase 7) | R23 | 7 |
| croft-stack `CHANGELOG.md`, a `sessions/` record of the converge | registry copy | 7 |
| discovery roadmap log; CroftC `.claude/CLAUDE.md` focus line | M5 done | 7 |

`docs/sources/*` other than `arecipe-spec.md` are dated research papers that describe the
design as it was assessed; they are not rewritten (recorded as deliberate).

## Open Questions

| # | Question | Recommendation | Tag |
|---|---|---|---|
| Q1 | ~~What does arecipe count?~~ | **RESOLVED 2026-12-07 (owner): the list below, as recommended** (answer "A" to the walked question) | resolved → phase 2 |
| Q2 | The exact replacement for "no backend … no analytics warehouse" | Drafted in the phase 7 PR for the owner to edit | PHASE-GATED (phase 7) |

**Q1, the recommended list** (96 wire names of the 512 allowed: 17 + 10 + 8×7 + 6 + 7):

1. **Pages, 17:** browse, mine, cookbook, meals, plan, archive, reference, timers,
   settings, account, recipe, dish, editor, signin, guide, changelog, usage. Never which
   recipe, cookbook or cook.
2. **Features, 10:** search used (once per visit to Browse, never the words); a filter
   turned on; cook mode started; the share button used; a recipe added to the meal plan; a
   timer started; a draft saved; a recipe published; a guide section opened; the theme
   switched. (The proof's "a recipe opened from a list" is dropped: the page count and the
   moves already say it. Its one "saved" is split, because saving a draft and publishing
   are different acts.)
3. **Timings, 8:** the three every Croft app gets (page load, first paint, largest paint)
   and five of arecipe's own — time until the first browse result, and until a recipe, a
   cookbook, the published meal plans and the drafts workspace ("Alchemy") are shown. Each
   is a count in one of seven coarse buckets.
4. **Region, 1:** one count a day for the broad region of the browser's time zone.
5. **Moves, 7:** browse → recipe, browse → cookbook, recipe → timers, recipe → plan,
   recipe → browse, cookbook → recipe, meals → recipe. (The proof's timers → recipe and
   planner → recipe are dropped: neither page has a way to a recipe, so the counter could
   never move.)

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

### Pass 3: Quality Gates — 2026-12-04

Context note: run in the session that drafted the plan, at the owner's request to keep
going; not a fresh context.
Deliverable: a cook can read on a "Usage data" page exactly what arecipe counts and would
send, and (last phase) the production site's totals reach the receiver — observed by the
wiring e2e and by one real visit read back with `tally show`. Spot-check: croft-pwa
`tsconfig.lib.json`, `playwright.config.ts`, the library's `Logger` option; arecipe
`src/log.ts`; bases `efec756` and `239982e`.

**TDD ordering:**
- Every phase names its tests before its code. Phase 2 gained a wiring e2e (the registry
  is served); phase 6 gained one (the wipe through a real page).
**Tests that can fail:**
- The scan test is tried against its two target failures by hand. `app.ts`'s choice is a
  six-case table. Edges named for the storage name, the browse once-guard and the wipe.
**Observability:**
- One `info` line per page from `app.ts` (origin class, destination); arecipe's logger
  passed to the library; nothing about counts above `debug`.
**Debugging readiness:**
- A commit per phase; a checkpoint after 1a; phase 7 has a stated rollback.
**Validation calibration:**
- Every phase now has a Validation line; phase 7 keeps the external-write tier and is done
  only when observed.
**Concurrency honesty:**
- Map confirmed; sequential plan.
**Discovery:**
- D3 was resolved in Pass 2 and D1 in this pass, both by reading; D1 changed Q1's list
  (search is once per visit; "saved" split into saved and published; two moves that the
  app cannot make were dropped). D2 and D4 need a run and stay in Phase 0. Dispositions are declared on all four.
**Coherence:**
- Two hedges resolved (`tsconfig.lib.json` already covers the new file; how the second
  build is served). The "documents at the end" shape was removed: each document moved to
  the phase that makes it true (2, 3, 4, 7); phase 6 is the wipe alone.
**Documentation impact:**
- Table updated to match.
**Confirmed ready:** ready to start Phase 0 and phase 1. Phase 2 onward is gated on Q1.

## Execution Log

### Phases 2–6, built 2026-12-07 on `claude/usage-measurement-arecipe-build` (PR #116)

Commits: `505b64c` (phase 2), `1740e90` (3), `f2260a6` (4), `025d1cb` and the search-test
commit after it (5), `de6bdfe` (6), `2075d9f` (log levels). Gate at the end: `npm run test`
green — 1333 unit, 363 e2e.

**What differs from the plan text above, and why:**
1. **Feature names start `feature_`, not `feat_`.** The contract (§ 2) fixes the prefix
   per kind; the proof's `feat_` predates it. Decision 13 holds for timings and moves.
   "Saved" is two names, `feature_draft_save` and `feature_publish`.
2. **A page view is counted beside `mountShell`,** so the return leg of a sign-in (which
   forwards before anything is shown) is not counted. Decision 15 said both loads would
   be; counting only a screen that was shown is the same rule as for every other bounce.
3. **Search is counted on a cookbook as well as on Browse** (both have the box), once per
   visit to each; the disclosure says so.
4. **`time_meals_load` fires when the list of published plans has been drawn,** not at the
   shell mount D3 named: the mount shows "loading…", which is not the plans.
5. **The shared modules do not import counting.** The share button takes `onUse` and the
   guide's highlight takes `onJump`; the theme switch is counted in `nav.ts`. So their
   unit tests run unchanged.
6. **Counting cannot break a screen:** `pageView`, `used`, `usedOnce` and `shown` drop the
   call with one warning if the instance cannot be made.
7. **The wiring test's "in the next-report preview" is true only before the first send.**
   A page sends what is due as it loads (on a local build, to the console), so by the time
   the cook reaches Usage data the recipe view shows as "sent 1" and the next report holds
   what came after. The e2e asserts exactly that, and separately that the report made at
   load carried the recipe view.
8. **The guide entry had to be reworded once:** its question phrasings pulled one of the
   guide search's 24 fixed questions off its right answer (20/24 against a floor of 21).
9. **Local builds use the storage name `local`, previews `preview`** (the plan said "the
   separate name").

**Tests that could fail, and did when the code was broken on purpose:** an undeclared name
fails the typecheck; a deleted page line, and an undeclared literal, fail the scan; in the
browser suite — a filter counted when turned off, search counted at every pause, an empty
search counted (this one survived at first; the test now types spaces), a timing counted
twice, the query kept in the page label, a guide deep link counted as a jump; in the unit
suite — a preview given the receiver, the published site given a storage name, the
preview exception removed, the safety wrapper rethrowing, the wipe keeping an "on", the
wipe's key pattern loosened. One change no test noticed turned out to be code that guarded
nothing (the library's info lines mapped down to debug) and was removed.

**Not proven end to end** (recorded in `TODO.md`): `feature_publish`, `feature_plan_add`,
`time_cookbook_load`, `time_meals_load`, the moves browse → cookbook, cookbook → recipe and
Menu → recipe (the hermetic suite cannot sign in or build a plan from real recipes); the
wipe through the real danger zone; the published-site branch of `app.ts`.

**Documents done in their phases:** `measure-proof/README.md` (2); `CLAUDE.md`,
`docs/SECURITY.md` (3); `README.md`, the user guide (4); `TODO.md` (6). CroftC
`.claude/SHARED-CODE.md` consumer row: its own PR.

### Phase 7, 2026-12-21: sending on (built; not yet observed)

- **The Android run of M4** was done first, on the registered Samsung (Chrome 159) against
  the published croft-pwa site: a first load posted to `tally.croft.ing` and got 200;
  "Send now" posted the rest and the panel showed the acknowledgement; with sharing off,
  two visits and "Send now" made no request. No overflow at 384px. The phone's time zone
  is Asia/Ho_Chi_Minh, so its visits count under region `asia`.
- **Owner's word, 2026-12-21:** sharing on by default; the switch that turns it off is the
  main button on the Usage data page; a link to that page in every page's footer.
- **Built:** `TALLY_ENDPOINT` read by the build with the library's own check and defined
  into the page bundle; named in the CSP; set in BOTH jobs that replace the live site
  (`ci.yml` deploy and `snapshot-refresh.yml`), pinned by
  `tests/unit/ci/deploy-builds.spec.ts`. The footer link. The button styling, in
  `styles.css` (the library marks "Send now" as the primary one). The wording list of
  step 2, re-grepped.
- **Differs from the plan:**
  1. The plan named the `ci.yml` deploy job only. The daily snapshot refresh also rebuilds
     and replaces the live site, so without the address there the site would stop sending
     each time a seed cook published. Found the same day through the release signing seed,
     which that job also lacked.
  2. `src/pages/user-guide-view.ts:257` ("no server in the middle") is left: it is about
     reading a record from its author's store, and stays true.
  3. Left as dated research, not rewritten: `docs/sources/arecipe-novelty-*.md`,
     `arecipe-discoverability-brief.md`, `arecipe-enshittification-gradient.md`,
     `arecipe-crashability-review.md`, and the two `RUN-*-SUMMARY.md` files.
- **Observed, 2026-12-21.** The receiver's copy was converged first (croft-stack `b06bc25`,
  16:55Z to 16:59Z; tally alone restarted). This change merged as #118 and deployed in run
  50852366004 (build `a9d76ec`, signed). A supervised visit at 17:05Z from a clean browser
  profile at 390px: the first load of Browse posted `page_browse`, `active_day__americas`
  and `time_load__le_500` and got 200; "Send now" posted the rest and got 200; the panel
  showed the time of the last report; storage keys were the plain `tally:arecipe:*`.
  `tally show` on the host lists those eleven names for arecipe, `added 2`, nothing dropped.
  With sharing turned off, two more visits made no request. No overflow.
- **Not observed:** a preview making no request after the change (the pr-118 preview was
  already removed when the check ran; the unit tests of `placementFor` and the earlier
  pr-116 observation stand in). `arecipe_treatise` was not checked for the old claim.

### 2026-12-22: five once-a-day counters in place of the six regions (built; not deployed)

A later change, not a phase of this plan. Its plan and decisions are croft-pwa
`plans/2026-12-21-plan-tally-places-and-agents.md` (row P10); the contract is version 3
(croft-pwa `docs/TALLY-CONTRACT.md` § 2). The library pin moved to croft-pwa `6649151`.
The registry stopped declaring `active_day` and declares `active_place`, `active_browser`,
`active_engine`, `active_system` and `active_device`: 47 counters, 125 names on the wire.
The Usage data page gained two sentences, Settings → About and the user guide one each.
Merging deploys the site, so it waits for the receiver to be converged with the new
registry; the supervised visit is recorded in the croft-pwa plan. Q1's accepted list above
is the list as it was on 2026-12-07.

## Next pass

None. Phases 0–7 are done and observed. What is left open is in `TODO.md` § Usage counts.
