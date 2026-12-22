# arecipe — TODO / backlog

> Known work only — items whose shape is already decided, and which may therefore be
> proposed as work. Anything still an open question (decide / verify / investigate /
> reconcile) belongs in the backlog of record, `discovery/alpha/ROADMAP_TODO.md`,
> however small or operational it is. Tracking scheme: `CroftC/.claude/TRACKING.md`;
> the two piles and why: its § "Two piles". Cross-reference E-numbers where an item
> here implements a backlog row.

Actionable, not-yet-scheduled items. Feature deferrals with rationale live in
`docs/BUILD-PLAN.md` § Deferred; this file is for tooling/QA follow-ups and
loose ideas a later session can pick up.

## Open

- [ ] **`security / deps` is red: 1 blocking (in the npm tree — vite, vitest, happy-dom, zod, …
  are the flagged packages; main's scheduled run went red 2026-10-26).** Triaged in the
  workspace-wide advisory pass, croft-stack first: the handoff prompt is croft-stack
  `TODO.md` § Open, "Advisory triage, workspace-wide" (filed 2026-10-27).

## Bugs

- [x] **Loopback (local dev) sessions can't refresh their token except on
      signin.html.** _Resolved 2026-07-16._ The loopback OAuth `client_id` used
      to encode the initiating page's pathname (`buildLoopbackMetadata` →
      `redirect_uri` from `location.pathname`), so a token obtained on
      `signin.html` was bound to signin.html's client and a refresh on any other
      page was rejected with "Token was not issued to this client" — and
      signin.html redirects away once authed, leaving no reachable authed page to
      refresh on. **Fix:** `buildLoopbackMetadata` now enumerates every authed
      page's `redirect_uri` in one **pathname-independent** `client_id`
      (`LOOPBACK_REDIRECT_PATHS`, `signin.html` first as the callback landing +
      `redirect_uris[0]`). The atproto loopback spec permits repeated
      `redirect_uri` params (verified against `@atproto/oauth-types`), so the
      client_id is byte-identical on every page and a token minted during sign-in
      refreshes anywhere. Production/hosted was always unaffected (one fixed
      `client_id` from `client-metadata.json`, asserted byte-identical). The
      `@live` `two-tab-live` / `two-device-read` forceRefresh specs are
      un-`fixme`'d and force the refresh on `mine.html` (a different page than
      signin.html). _Noted 2026-07-10._

## Shared code (`CroftC/.claude/SHARED-CODE.md`)

- [ ] `src/auth/providers.ts` is a copy of croft-pwa's `src/signin/providers.ts` (the
      sign-in provider registry; header says so). Registered in SHARED-CODE.md § Register of
      copies (rule 4: a copy is debt with a name), so audit check 47b NOTEs it until this
      closes: consume the registry from the `croft-pwa` package once it exports it
      (croft-pwa is a package since 2026-09-08; pin `github:CroftCommunity/croft-pwa#<sha>`,
      rule 1), then delete the file and the register row in the same landing.

## Tooling / QA

- [ ] **Mocks: the two sketches carry a version but no captured counterpart; the first
      captured mock is owed** (`CroftC/.claude/MOCKS.md` rules 1–2 and 8). `mocks/dish.html`
      and `mocks/recipe-flip.html` (moved from `docs/mockups/` 2026-08-30) are sketches —
      drawings in their own CSS, not built from the app — versioned as v1 with the baseline
      they were drawn at. Under P4 arecipe's Proposed frame is a capture of a PR preview and
      its Current frame a capture of production: `scripts/mock-snaps.mjs --as current --url
      https://arecipe.app/` and `--as proposed --url https://arecipe.app/pr-preview/pr-N/`.
      Owed: the next UI change opens a PR, captures both columns with that script, and lands
      the first `mocks/<slug>.html` whose Proposed column is real pixels with a
      `mock-proposal` meta — at which point the two sketches are either re-captured against
      the built version or retired. `runs/<slug>/shots/*-390.png / *-1280.png` is the same
      act done per run since 2026-07-23; the script standardises the frames and names the sha.

- [x] **Per-PR preview deploys.** Every same-repo PR gets a live, read-only
      copy of the built app at `arecipe.app/pr-preview/pr-N/`, torn down on
      close. Plain-git deploy (`scripts/pages-deploy.sh`), no third-party
      actions. _See `docs/PREVIEWS.md`._

- [x] **Evaluate `pwa-check` for PWA validation.** _Evaluated 2026-07-16 →
      **periodic / pre-release, not the hermetic gate.**_ Ran
      `@pwa-today/pwa-check@0.0.7` against the built app: 27 pass, 12 warn, 0
      fail. It statically validates manifest completeness/validity + icon
      reachability + SW handler presence — a real regression class the Playwright
      suite doesn't assert — but it never runs the SW, so it is blind to
      arecipe's actual PWA risk (offline boot, SW nav fallback), which Playwright
      already covers. `--fail-on-warn` is unusable here (10/12 warnings are
      intentional omissions and 8 carry no code, so `--ignore-warn` can't silence
      them). Deterministic; needs a served build + `npx` fetch. Full brief with
      raw findings + a narrow `fail===0`-only gate suggestion for later:
      `docs/sources/PWA-CHECK-EVALUATION.md`. _Noted 2026-07-09 during the
      recipe-cookbook-ui branch._

## Ideas / loose

- [ ] **RUN-RECIPE-META-STRIP follow-on: difficulty storage B1→B2.** The recipe
      meta strip (serves / time / difficulty) ships difficulty as an **open-world
      `difficulty` (number 1–5) extension field** on `exchange.recipe.recipe`,
      written only on records arecipe authors (owner decision **O1 = B3**, see
      `runs/recipe-meta-strip/D0-discovery.md`). B3 is invisible on recipes
      authored by other apps. Follow-ups, in order: **(B1)** propose a `difficulty`
      field to **recipe.exchange** upstream so the field name converges across
      clients rather than forking; then, if a cross-app answer is wanted before/if
      B1 lands, **(B2)** consider an `app.arecipe.recipeMeta` sidecar record
      (strongRef to the recipe + the meta fields) so difficulty can attach to
      *any* recipe including other people's — at the cost of a second record and a
      read-time join. serves (`recipeYield`) and time (`prepTime`/`totalTime`) are
      already upstream (Path A) and need none of this. _Noted 2026-07-23._

- [x] **Give Browse the Cookbook cache-first SWR paint.** _Superseded 2026-09-08:
      Browse now paints first from the precached build-time snapshot (D2,
      `plans/2026-07-23-2-plan-bundle-precache.md`), serves later boots from
      IndexedDB via the hydration marker (#86), keeps a refetched cook across a
      debounced reload (#72), and revalidates by repo rev off the critical
      path — a cold Browse load no longer waits on the network._ Original
      note: Cookbook paints from
      the IndexedDB cache instantly, then revalidates in the background (see
      `src/pages/cookbook.ts` `showFeed` + `readFeedMeta`/`writeFeedMeta`). Browse
      caches records to IndexedDB with offline fallback + a sessionStorage
      back-nav restore, but does NOT do that cache-first-then-revalidate paint —
      a cold Browse load waits on the network. Worth porting the SWR pattern so
      Browse paints stale-then-fresh like Cookbook. Now that Browse paginates at
      50 (`6a3adde`), a lazy/deferred load of later pages could compound the win.
      _Noted 2026-07-10._

- [x] **Cook-search typeahead** — the handle inputs in Browse and add-a-cook
      (meals palette) suggest accounts as you type, via Bluesky's
      `app.bsky.actor.searchActorsTypeahead` (public AppView, CORS-open, no auth).
      Answers the "you have to know someone's exact username" friction without
      indexing 38M accounts client-side. _Shipped — see
      `plans/2026-07-10-2-plan-cook-search-typeahead.md`._

- [ ] **A dedicated "Why Bluesky?" page.** The user guide now opens with a
      plain-English explainer of the Bluesky tie-in (`guide-entry-bluesky` in
      `src/pages/user-guide-view.ts`: open accounts + public storage, your
      recipes live with you, password never touches arecipe). That's the short
      version — a standalone page could go deeper (what a PDS is, portability,
      what "public" really means, account creation walkthrough) and be
      linkable from outside the guide, including from sibling Croft projects
      (e.g. Croft.img) that share the same "why Bluesky?" question. When it
      lands, point the guide's "(A fuller 'Why Bluesky?' page is planned)"
      line at it. _Noted 2026-07-18 during the user-guide expansion run._

- [x] **User-guide page for recipe import + Web Share Target.** _Started
      2026-07-18: `user-guide.html` (`src/pages/user-guide.ts` +
      `user-guide-view.ts`), linked from Settings → About; first entry was the
      share-to-import walkthrough. Expanded later the same day to fifteen
      narrative entries (Bluesky explainer, Browse, cooks, filters/tastes,
      Cookbook + sharing, recipe anatomy, focus, reference, fun facts, hide,
      comments, meals, publishing, shopping lists) with staged screenshots in
      `assets/guide/` regenerated by `tools/guide-shots.mjs`._ The UI is stable
      enough now to document accurately (that's
      the payoff of a stable surface — the docs won't rot). Import is
      **SHARE-ONLY** (the manual "Import from link" button was removed
      2026-07-18) — so the guide's job is largely teaching the share gesture and
      being **honest about the CORS reality** rather than overpromising. Facts to
      encode (in the share entry, all verified in this run):
      - **Share to arecipe** (Web Share Target, **installed PWA on
        Android/Chromium only — iOS Safari doesn't support it; desktop has no
        import path**): share a recipe into arecipe from the phone browser.
        Sharing **selected recipe text** imports with **no fetch at all** (the one
        path that fully sidesteps CORS) — the tip worth leading with. Sharing a
        **bare link** only hands over the URL, and most sites block cross-origin
        reads (measured: 7 of 8 popular recipe sites send no permissive CORS
        header), so that path usually falls back to a **paste** box — paste the
        page source or the visible recipe text.
      - Either way you get a prefilled **local draft** that opens in the editor;
        **nothing publishes** until you hit Publish.
      - **Parse coverage:** schema.org/Recipe JSON-LD (the near-universal case)
        and a plain-text heuristic; a partial import leaves the missing side blank
        (never fabricated); provenance (source link) is attached and shown.
      - The single "own words" etiquette line shown near Publish for imported
        drafts is the natural place to point cooks at attribution norms.
      Source of truth for accuracy: `plans/2026-07-18-1-plan-recipe-import.md`.
      _Noted 2026-07-18 during the recipe-import run._

- [x] **Ingredient normalization + substitution engine — M1, M2 and M3 landed
      2026-09-09/10** (PRs #97 vocabulary + resolver, #98 search by ingredient,
      #99 substitutions on the vocabulary with PR #87's shell, #100 the “?”
      correction overlay + Settings export). Plan, with every phase's as-built
      notes and the Phase 0 census that re-based its sizing (corpus 4,113 records
      / 35,274 lines, not ~289):
      `plans/2026-08-12-1-plan-ingredient-normalization-and-substitutions.md`.
      The external-DB amendment (USDA FDC / FoodOn / FoodKG) was **not adopted**:
      the census showed the corpus itself is a rich enough seed, and the
      licensing claims were never verified. Cross-repo: discovery ROADMAP_TODO
      **E119**. _Landed 2026-09-10._

- [ ] **Ingredient vocabulary — what's left after M3.** (a) ~~Owner review of the
      shipped vocabulary~~ — a review pass ran 2026-09-14 (`_meta.reviewed: true`,
      `reviewedBy` names it); the owner's spot-checks on the taste calls stay
      open; originally: `src/recipes/ingredientkeys.json` shipped
      `_meta.reviewed: false`; read `runs/ingredient-normalization/REVIEW.md`
      (61 promotion candidates, alias merges, the tail), edit
      `scripts/ingredient-vocab-seed.json`, re-run `node scripts/build-ingredientkeys.mjs`,
      flip the flag — the review report now also lists the 58 mined "X or Y"
      pairs (`runs/ingredient-normalization/ALTERNATIVES.md`); a wrong pair is a
      vocabulary problem — and `FUZZY-EVAL.md` names generic single-word keys
      (`powder`, `sauce`, …) and junk ones (`clove garlic`, `non-iodised salt`) the
      corpus battle-test exposed. (b) ~~Phase 5~~, (c) ~~mining the "or" lines~~,
      (d) ~~the GATE~~ and M4 all landed 2026-09-14 (coverage 82.5% → 86.7%
      deterministic → 89.1% with the lexical fuzzy tier; the MiniLM path declined
      — CSP gate + 23 MB). Phase 9 landed the same day (community aliases as
      `app.arecipe.ingredientAlias` records: `plans/2026-09-14-plan-community-ingredient-aliases.md`);
      what remains of the whole plan is the owner's vocabulary review (a) and,
      when there are real records, `--aliases-from` + proposing the record type to
      lexicon.community.
      _Noted 2026-09-10, updated 2026-09-14._

## Design standard gaps (croft-pwa/docs/DESIGN.md)

- [x] ~~**Sign-in copy: the noun is "atmo provider", not Bluesky.**~~ DONE 2026-08-30 (signin-pattern). `src/pages/signin.ts`
  says *Sign in with your Bluesky handle to save recipes…* and the placeholder names
  `name.bsky.social` for a field that takes a handle on any host. Use the sheet's words
  and the verbatim gloss (DESIGN.md § Copy). Workspace audit check 45 FLAGs this until it
  changes.
- [x] ~~**Adopt the sign-in flow.**~~ DONE 2026-08-30 (signin-pattern; `src/auth/providers.{json,ts}`, `tests/e2e/signin.spec.ts`, `tests/e2e/providers-live.spec.ts`). `signin.html` was handle-only with no provider registry
  and no Create. Adopt DESIGN.md § Flows › Sign in — registry with probed posture + live
  drift check, two panels split by posture, Create only where signups are open, the handle
  seam; reference `croft-pwa/src/signin/`. The dedicated page is a legitimate container
  (the sheet is the exception to "pages, not modals", not a mandate); the copy, registry
  and both-direction Create rule are not optional. Check 45 NOTEs the missing registry.

## Usage counts (tally) — what is left open after the build

From `plans/2026-12-04-plan-usage-counts.md` (phases 2–6 built 2026-12-07; sending turned on 2026-12-21, phase 7).

- [ ] **`arecipe_treatise` (the marketing page, a separate repo) may still say "no backend".**
      Not checked when the wording here was rewritten on 2026-12-21.
- [ ] **Counters with no browser test of their own.** Recorded by a line of code that the
      scan test (`tests/unit/tally/recorded.spec.ts`) sees, but not exercised end to end,
      because the hermetic suite cannot sign in or build a plan with real recipes:
      `feature_publish`, `feature_plan_add`, `time_cookbook_load`, `time_meals_load`, and
      the moves browse → cookbook, cookbook → recipe and Menu → recipe. A `@live` spec
      could cover them.
- [ ] **The data wipe keeping "sharing off" has no end-to-end test.** The danger zone
      mounts only with a real session; the behaviour is unit-tested with the library's own
      sharing object (`tests/unit/account/wipe.spec.ts`).
- [ ] **The five once-a-day counters are built and not yet observed on the published site**
      (2026-12-22; `active_place`, `active_browser`, `active_engine`, `active_system`,
      `active_device` in place of `active_day`). Merging deploys, so the merge waits for the
      receiver to be converged with arecipe's new registry (croft-stack, croft-pwa
      `plans/2026-12-21-plan-tally-places-and-agents.md` steps 4 and 6). Then one supervised
      visit: the five names arrive and nothing is dropped.
- [ ] **`active_day` leaves the receiver's copy of the registry 35 days after this deploys.**
      Until then a device may still send a count it made before the change. The dated step
      is croft-stack's; nothing in this repo declares the name any more.
- [ ] **The Settings → About sentence and the user guide's added sentence are drafts** for
      the owner to read in the PR (the page sentences and the five counter lines are the
      owner's own words). The guide also still says the totals have "nothing in them about
      you"; they now carry one word about the device's type.
- [ ] **The gate cannot run the published-site branch** (plain storage keys, a receiver):
      the suite runs on loopback. It is covered by unit tests of `src/tally/app.ts` and, in
      phase 7, by one supervised visit.
