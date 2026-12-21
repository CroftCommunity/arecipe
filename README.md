# arecipe

An SPA/PWA enshittification-resistant recipe-sharing application. Built on the AT
Protocol, delivered as a static PWA with no application backend: no accounts of its own, no user
database, no personal data. The published site sends anonymous usage counts (names and numbers, no identity, no content), which a cook can read in full and turn off. Recipes live in the user's own
PDS as `exchange.recipe.recipe` records and render on recipe.exchange with no
coordination.

The `a` is for Amanda. Domain: arecipe.app.

## Building / development

Vanilla TypeScript (strict) + esbuild; no framework. Tests: Vitest (unit) +
Playwright (e2e against the built bundle).

```sh
npm install                 # dev dependencies
npx playwright install chromium   # once, for the e2e browser

npm test                    # the full hermetic gate: lint + typecheck +
                            # unit + build + e2e (what CI runs on push)
npm run build               # static bundle -> dist/
npm run serve               # serve dist/ at http://127.0.0.1:4173
```

Two test tiers: the **hermetic** tier above needs no credentials or network
beyond localhost and runs in CI on every push. The **`@live`** tier (real-PDS
suites, run via `npm run test:live`) needs the out-of-band test-account
credential in a gitignored `.env` and runs locally as a phase gate — never in
push CI.

Page-per-destination (no router): each top-level surface is its own document —
`index.html` (Browse), `cookbook.html` (Cookbook — your own recipes plus a
bounded reach: starter cooks + who you follow/your followers on Bluesky, and
their recipes; `?did=<did>` is a shareable public view of anyone's cookbook.
The legacy `friends.html` redirects here), `plan.html` (Plan — the meal-plan
builder: assign recipes to days), `meals.html` (Menu — your published meal plans
and their calendar; owns the `?mealplan=` share links), `reference.html`
(Reference — static kitchen charts) and `timers.html` (Timers), both desktop
tabs that leave the mobile bottom bar, `mine.html` (Alchemy — your account-free
drafting workspace, reached from Cookbook rather than a tab),
`signin.html` (the dedicated
sign-in page — "Choose your atmo provider", the workspace sign-in pattern from
`croft-pwa/docs/DESIGN.md`: pick a provider or bring a handle; atproto OAuth, forwards to
Cookbook on success),
`settings.html`, `usage.html` (Usage data: everything the app counts about its own use,
shown in full, with the switch that turns sharing off — linked from Settings), plus `recipe.html`, `dish.html` (compare a dish's alternative
versions side by side — the recipe page's "View All"), and `editor.html`.

Diagnostic logging: append `?debug=1` (or set any `localStorage` `debug`
entry) to see `[arecipe]` debug/info console logs; production stays quiet
except warn/error.

The executable build plan lives at
[plans/2026-07-07-1-plan-build-execution.md](plans/2026-07-07-1-plan-build-execution.md).

## Docs

- [docs/SECURITY.md](docs/SECURITY.md) — security posture: the backendless
  atproto trust model, DPoP-bound credentials and library-owned storage, and the
  CSP/SRI/zero-third-party XSS defense.

- [docs/PHILOSOPHY.md](docs/PHILOSOPHY.md) — philosophy and goals: incentive alignment
  through design, the three-commitments/six-tests model, and the bounded claims.

- [docs/STACK.md](docs/STACK.md) — the stack: static PWA, atproto client, no application backend,
  multi-authority signed delivery, and the open stack decisions.

- [docs/BUILD-PLAN.md](docs/BUILD-PLAN.md) — phased build order (Phase 0 read-only
  interop → Phase 4 launch), TDD-driven, dependency-respecting.

- [docs/PRACTICES.md](docs/PRACTICES.md) — development practices proven in this
  repo (deploy verification, test tiers, guarded writes, fixture discipline);
  successor to the peadoubleueh lessons docs.

- [docs/OUTREACH.md](docs/OUTREACH.md) — SEO and socialization: the honest niche
  target, the LLM-retrieval angle, and the six-month beachhead criteria.

- [docs/PREVIEWS.md](docs/PREVIEWS.md) — per-PR preview deploys (**live**): every
  pull request gets a live, read-only copy of the built app at
  `arecipe.app/pr-preview/pr-N/`. Plain-git deploy, no third-party actions.

- [plans/2026-08-12-1-plan-ingredient-normalization-and-substitutions.md](plans/2026-08-12-1-plan-ingredient-normalization-and-substitutions.md)
  — the **ingredient vocabulary**: how a recipe's ingredient lines are keyed to
  ~1,000 canonical ingredients (search by ingredient, swaps that follow the
  ingredient rather than the spelling, the “?” that teaches the app a new one).
  The vocabulary is generated: edit `scripts/ingredient-vocab-seed.json`, run
  `node scripts/build-ingredientkeys.mjs`, read
  `runs/ingredient-normalization/REVIEW.md` before committing the regenerated
  `src/recipes/ingredientkeys.json`. The Phase 0 census that sized it is beside
  the report.

- [agents.md](agents.md) — the agent guide, published at
  [arecipe.app/agents.md](https://arecipe.app/agents.md) (HTML mirror generated
  at build time; discovered via `/llms.txt`): how AI agents should extract,
  attribute, and share recipes, what the primary US sources say about recipe
  copyright (cited, never concluded), and how to read arecipe's public atproto
  records instead of scraping HTML.

## Source artifacts

`docs/sources/` holds the upstream research and specification the docs above are
synthesized from. The v0.3 spec (`docs/sources/arecipe-spec.md`) is the technical
source of truth; the summary docs carry the reasoning.

> Note: some material in the originating threads concerns the sibling **Drystone**
> project rather than arecipe. That content is intentionally left to the Drystone
> sessions and is not filed here. This repo is arecipe-only.
