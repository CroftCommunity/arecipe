// Account page: DOMAIN settings (blockdoku split) — who you are, sign out.
// App management lives on settings.html.

import { renderDangerZone } from '../account/danger-zone.js';
import { wipeLocalData, wipePdsArecipeData } from '../account/wipe.js';
import { bootSession } from '../auth/boot.js';
import { mountBuildStamp } from '../build-stamp.js';
import { resolveDidDoc } from '../identity/did.js';
import { log } from '../log.js';
import { mountShell } from '../nav.js';
import { pageView } from '../tally/app.js';
import { retryOnce } from '../retry.js';
import { getSessionSince } from '../auth/session-hint.js';
import { mountMembersList } from '../social/cookbook-members-view.js';
import { renderCalendarPublishSection } from '../publish/calendar-account-section.js';
import { createCalendarClient } from '../publish/client.js';
import { listPdsPlans } from '../recipes/meal-plan-sync.js';
import type { LocalPlan } from '../recipes/meal-plan-local.js';
import { createDietPreference, DIET_OPTIONS } from '../recipes/diet-preference.js';
import {
  createShoppingPrefs,
  normalizeStaples,
  normalizeSubstitutions,
  type ShoppingPrefs,
} from '../recipes/shopping-prefs.js';
import { INGREDIENT_VOCABULARY } from '../recipes/ingredient-vocabulary.js';
import { keyCookSubstitution } from '../recipes/substitutions.js';
import { createIngredientCorrections } from '../recipes/ingredient-aliases-local.js';
import { mirrorIngredientAliasesDown, publishIngredientAlias } from '../recipes/ingredient-aliases-pds.js';
import type { Agent } from '@atproto/api';
import { createReachPrefs } from '../social/reach.js';
import {
  CUISINE_OPTIONS,
  MEAL_OPTIONS,
  createTastePreference,
  type TasteOption,
  type TastePreference,
} from '../recipes/taste-preference.js';
import { renderReleasePanel } from '../release/panel.js';
import { bakedPubkeyHex } from '../release/build-meta.js';
import { createReleaseConfig } from '../release/config.js';
import { notifyReleaseConfigChanged, requestSwReleaseMeta } from '../release/sw-meta.js';
import { checkOriginManifest } from '../release/verify.js';
import type { BuildInfo } from '../build-stamp.js';
import { registerServiceWorker } from '../sw-register.js';

const el = (tag: string, className?: string, text?: string): HTMLElement => {
  const node = document.createElement(tag);
  if (className !== undefined) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

/** The standing taste filters, both buckets under one "Taste" section:
 *  "Only show me" (the app-wide dietary preference — a whitelist, moved here
 *  from Settings) above "Never show me" (exclusions, by meal + cuisine).
 *  Device-local, applied across Browse, Cookbook, and the meal planner. The
 *  never bucket renders as a titled block whose Meals ▾ / Cuisines ▾ dropdowns
 *  (the Browse `.facet-dd` popover idiom) pick values to EXCLUDE site-wide;
 *  each summary carries a count bubble so selections show while collapsed. */
const renderTastePrefs = (): HTMLElement => {
  const store = createTastePreference();
  let pref: TastePreference = store.load();

  const section = el('section', 'settings-section taste-prefs');
  section.dataset['testid'] = 'taste-prefs';
  section.append(el('h3', 'section-title', 'Taste'));

  // "Only show me": the app-wide dietary preference. Written here, read by
  // Browse's renderCurrent. The id is the anchor the Browse diet link targets.
  const only = el('div', 'taste-only-block');
  only.id = 'diet-preference';
  only.dataset['testid'] = 'diet-preference';
  const dietPref = createDietPreference();

  // Heading row: the bucket title with the AND/OR mode toggle right-aligned
  // beside it. 'all' = recipe must satisfy every checked diet; 'any' = one is
  // enough (flexible setups like "vegetarian or gluten-free both work").
  const onlyHead = el('div', 'taste-bucket-head');
  onlyHead.append(el('h4', 'taste-bucket-title', 'Only show me'));
  let dietMode = dietPref.loadMode();
  const modeToggle = el('button', 'diet-mode-toggle') as HTMLButtonElement;
  modeToggle.type = 'button';
  modeToggle.dataset['testid'] = 'diet-mode-toggle';
  const refreshModeToggle = (): void => {
    modeToggle.textContent = dietMode === 'all' ? 'Match all (and)' : 'Match any (or)';
    modeToggle.title =
      dietMode === 'all'
        ? 'Recipes must match every checked diet. Tap to require any one instead.'
        : 'Recipes may match any one checked diet. Tap to require all instead.';
    modeToggle.setAttribute('aria-label', modeToggle.title);
  };
  modeToggle.addEventListener('click', () => {
    dietMode = dietMode === 'all' ? 'any' : 'all';
    dietPref.saveMode(dietMode);
    refreshModeToggle();
    log.debug('diet', 'mode toggled', { mode: dietMode });
  });
  refreshModeToggle();
  onlyHead.append(modeToggle);
  only.append(onlyHead);

  only.append(
    el(
      'p',
      'status',
      'Your standing dietary preference. Browse hides recipes that don’t match. Leave all unchecked to show everything.',
    ),
  );
  const selectedDiet = new Set(dietPref.load());
  const dietBoxes: HTMLInputElement[] = [];
  for (const option of DIET_OPTIONS) {
    const row = el('label', 'starter-row');
    row.dataset['testid'] = 'diet-row';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.dataset['token'] = option.token;
    box.checked = selectedDiet.has(option.token);
    box.addEventListener('change', () => {
      const chosen = dietBoxes.filter((b) => b.checked).map((b) => b.dataset['token'] ?? '');
      dietPref.save(chosen);
      log.debug('diet', 'toggled', { token: option.token, on: box.checked });
    });
    dietBoxes.push(box);
    row.append(box, el('span', undefined, option.label));
    only.append(row);
  }
  section.append(only);

  // "Never show me": a title block over per-dimension dropdowns. Everything
  // picked here is a standing EXCLUSION — hidden from every feed site-wide.
  const block = el('div', 'taste-never-block');
  block.dataset['testid'] = 'taste-never';
  block.append(el('h4', 'taste-bucket-title', 'Never show me'));
  block.append(
    el(
      'p',
      'status',
      'Meals and cuisines you pick here are excluded everywhere — hidden from Browse, your Cookbook, and the meal planner. Leave empty to show everything.',
    ),
  );

  // One multi-select dropdown per dimension — the same Meal ▾ / Cuisine ▾ idiom
  // as the Browse toolbar. The summary count bubble reflects how many values are
  // excluded on that dimension, visible without opening the dropdown.
  const dropdown = (
    label: string,
    options: readonly TasteOption[],
    dim: 'category' | 'cuisine',
  ): HTMLElement => {
    const details = el('details', 'facet-dd') as HTMLDetailsElement;
    details.setAttribute('name', 'taste-never'); // exclusive accordion (one open)
    details.dataset['testid'] = `taste-never-${dim}`;

    const summary = el('summary', 'facet-dd-summary');
    const badge = el('span', 'facet-count');
    badge.dataset['testid'] = `taste-never-${dim}-count`;
    const refreshBadge = (): void => {
      const n = pref.never[dim].length;
      badge.textContent = String(n);
      badge.style.display = n > 0 ? '' : 'none';
      badge.setAttribute('aria-label', `${n} excluded`);
    };
    summary.append(document.createTextNode(`${label} `), badge, document.createTextNode(' ▾'));

    const panel = el('div', 'facet-dd-panel');
    for (const o of options) {
      const opt = el('label', 'facet-dd-option');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = pref.never[dim].includes(o.value);
      box.dataset['testid'] = `taste-never-${dim}-${o.value.replace(/\s+/g, '-')}`;
      box.addEventListener('change', () => {
        const set = new Set(pref.never[dim]);
        if (box.checked) set.add(o.value);
        else set.delete(o.value);
        pref = { ...pref, never: { ...pref.never, [dim]: [...set] } };
        store.save(pref);
        refreshBadge();
      });
      opt.append(box, document.createTextNode(o.label));
      panel.append(opt);
    }
    details.append(summary, panel);
    refreshBadge();
    return details;
  };

  const controls = el('div', 'taste-never-controls');
  controls.append(
    dropdown('Meals', MEAL_OPTIONS, 'category'),
    dropdown('Cuisines', CUISINE_OPTIONS, 'cuisine'),
  );

  // Close an open dropdown when tapping outside it (mirrors the Browse toolbar).
  document.addEventListener('click', (event) => {
    for (const dd of controls.querySelectorAll<HTMLDetailsElement>('details.facet-dd[open]')) {
      if (!dd.contains(event.target as Node)) dd.removeAttribute('open');
    }
  });

  block.append(controls);
  section.append(block);
  return section;
};

/** The "Shopping list" section: device-local settings the meal-plan shopping
 *  panel reads. Two controls:
 *   - Staples: ingredients always assumed on hand (salt, pepper, water, …). A
 *     chip input (type + Enter/Add, tap ✕ to remove). They stay visible in the
 *     panel as a muted annotation but drop out of every copy / download / AI
 *     payload — so the copied list is shopping that still needs doing.
 *   - AI shopper instructions: free text folded into the "AI shopper" copy
 *     (e.g. "prefer versions we've bought before").
 *  Both are device-local (no account needed), so this renders for everyone. */
/** Phase 9: the device's ingredient corrections as app.arecipe.ingredientAlias
 *  records on the cook's own account — publish what this device confirmed, pull
 *  what other devices did. Signed-in only (writes need the session Agent); the
 *  Settings page keeps the device-local list, copy and clear. */
const renderIngredientAliasSync = (agent: Agent, resolvePds: () => Promise<string>): HTMLElement => {
  const block = el('div', 'ingredient-alias-sync');
  block.dataset['testid'] = 'ingredient-alias-sync';
  block.append(el('h4', 'taste-bucket-title', 'Ingredient corrections on your account'));
  block.append(
    el(
      'p',
      'status',
      'The ingredients you taught arecipe on this device (the “?” beside a line) can live on your account too, so your other devices know them — and so arecipe can consider them for everyone.',
    ),
  );
  const corrections = createIngredientCorrections();
  const row = el('div', 'settings-row');
  const publish = el('button', 'button', 'Publish') as HTMLButtonElement;
  publish.type = 'button';
  publish.dataset['testid'] = 'corrections-publish';
  const pull = el('button', 'button', 'Pull from account') as HTMLButtonElement;
  pull.type = 'button';
  pull.dataset['testid'] = 'corrections-pull';
  // Two lines, never one: the counts repaint after every action, and must not
  // clobber the action's own result ("Pulled 1") — the live harness caught it.
  const counts = el('p', 'status');
  counts.dataset['testid'] = 'corrections-sync-counts';
  const status = el('p', 'status');
  status.dataset['testid'] = 'corrections-sync-status';
  const refresh = (): void => {
    const all = corrections.all();
    const pending = all.filter((c) => c.publishedRkey === undefined).length;
    publish.textContent = pending === 0 ? 'Published' : `Publish ${pending} to your account`;
    publish.disabled = pending === 0;
    counts.textContent = `${all.length} on this device, ${all.length - pending} on your account.`;
  };
  const target = async (): Promise<{ pds: string; did: string }> => {
    const did = agent.did;
    if (did === undefined) throw new Error('no signed-in account');
    return { pds: await resolvePds(), did };
  };
  publish.addEventListener('click', async () => {
    publish.disabled = true;
    try {
      const t = await target();
      let n = 0;
      for (const c of corrections.all()) {
        if (c.publishedRkey !== undefined) continue;
        await publishIngredientAlias(agent, { name: c.name, key: c.key }, corrections, t);
        n += 1;
      }
      status.textContent = `Published ${n}.`;
    } catch (err) {
      log.warn('ingredient-aliases', 'publish failed', { error: String(err) });
      status.textContent = `Publish failed: ${String(err)}`;
    }
    refresh();
  });
  pull.addEventListener('click', async () => {
    pull.disabled = true;
    try {
      const { pulled, pruned } = await mirrorIngredientAliasesDown(corrections, await target());
      status.textContent = `Pulled ${pulled}${pruned > 0 ? `, removed ${pruned} deleted elsewhere` : ''}.`;
    } catch (err) {
      log.warn('ingredient-aliases', 'pull failed', { error: String(err) });
      status.textContent = `Pull failed: ${String(err)}`;
    }
    pull.disabled = false;
    refresh();
  });
  row.append(publish, pull);
  block.append(row, counts, status);
  refresh();
  return block;
};

const renderShoppingPrefs = (): HTMLElement => {
  const store = createShoppingPrefs();
  let prefs: ShoppingPrefs = store.load();

  const section = el('section', 'settings-section shopping-prefs');
  section.dataset['testid'] = 'shopping-prefs';
  section.append(el('h3', 'section-title', 'Shopping list'));

  // --- Staples (assumed on hand) ---
  const staplesBlock = el('div', 'shopping-staples-block');
  staplesBlock.append(el('h4', 'taste-bucket-title', 'Staples — assumed on hand'));
  staplesBlock.append(
    el(
      'p',
      'status',
      'Ingredients you always have (salt, pepper, oil, water…). They still show on the shopping list, marked “on hand”, but are left out of the copied, downloaded, and AI-shopper lists — so what you copy is shopping that still needs doing.',
    ),
  );

  const chips = el('div', 'staples-chips');
  chips.dataset['testid'] = 'staples-chips';

  const persist = (): void => store.save(prefs);
  const renderChips = (): void => {
    chips.replaceChildren();
    for (const staple of prefs.staples) {
      const chip = el('span', 'staple-chip');
      chip.dataset['testid'] = 'staple-chip';
      chip.append(el('span', 'staple-chip-label', staple));
      const remove = el('button', 'staple-chip-remove', '✕') as HTMLButtonElement;
      remove.type = 'button';
      remove.setAttribute('aria-label', `Remove ${staple}`);
      remove.addEventListener('click', () => {
        prefs = { ...prefs, staples: prefs.staples.filter((s) => s !== staple) };
        persist();
        renderChips();
      });
      chip.append(remove);
      chips.append(chip);
    }
  };

  const addRow = el('div', 'staples-add-row');
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'staples-input';
  input.placeholder = 'e.g. salt';
  input.dataset['testid'] = 'staples-input';
  input.setAttribute('aria-label', 'Add a staple ingredient');
  const addBtn = el('button', 'button staples-add', 'Add') as HTMLButtonElement;
  addBtn.type = 'button';
  addBtn.dataset['testid'] = 'staples-add';
  const commit = (): void => {
    const merged = normalizeStaples([...prefs.staples, input.value]);
    if (merged.length !== prefs.staples.length) {
      prefs = { ...prefs, staples: merged };
      persist();
      renderChips();
    }
    input.value = '';
    input.focus();
  };
  addBtn.addEventListener('click', commit);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commit();
    }
  });
  addRow.append(input, addBtn);
  staplesBlock.append(chips, addRow);
  section.append(staplesBlock);
  renderChips();

  // --- Substitutions (⇄ swap an ingredient for a preferred one) ---
  const subsBlock = el('div', 'shopping-subs-block');
  subsBlock.append(el('h4', 'taste-bucket-title', 'Substitutions ⇄'));
  subsBlock.append(
    el(
      'p',
      'status',
      'Swap an ingredient for one you prefer (e.g. ground hamburger → ground turkey, milk → lactaid milk). A swap follows the ingredient, not the spelling: “flour” swaps “2 cups flour” but leaves “bread flour” alone, and “smoked paprika” swaps only the smoked kind. On a recipe page tap “Apply ⇄” to see them; on the shopping list they’re swapped in for you.',
    ),
  );

  const subsList = el('div', 'subs-list');
  subsList.dataset['testid'] = 'substitutions-list';
  const renderSubs = (): void => {
    subsList.replaceChildren();
    for (const sub of prefs.substitutions) {
      const row = el('span', 'sub-chip');
      row.dataset['testid'] = 'substitution-chip';
      row.append(
        el('span', 'sub-chip-from', sub.from),
        el('span', 'sub-chip-arrow', ' ⇄ '),
        el('span', 'sub-chip-to', sub.to),
      );
      const remove = el('button', 'staple-chip-remove', '✕') as HTMLButtonElement;
      remove.type = 'button';
      remove.setAttribute('aria-label', `Remove ${sub.from} → ${sub.to}`);
      remove.addEventListener('click', () => {
        prefs = { ...prefs, substitutions: prefs.substitutions.filter((s) => s !== sub) };
        persist();
        renderSubs();
      });
      row.append(remove);
      subsList.append(row);
    }
  };

  const subsAddRow = el('div', 'subs-add-row');
  const fromInput = document.createElement('input');
  fromInput.type = 'text';
  fromInput.className = 'staples-input';
  fromInput.placeholder = 'e.g. ground hamburger';
  fromInput.dataset['testid'] = 'substitution-from';
  fromInput.setAttribute('aria-label', 'Ingredient to replace');
  const toInput = document.createElement('input');
  toInput.type = 'text';
  toInput.className = 'staples-input';
  toInput.placeholder = 'e.g. ground turkey';
  toInput.dataset['testid'] = 'substitution-to';
  toInput.setAttribute('aria-label', 'Replace it with');
  const subsAddBtn = el('button', 'button staples-add', 'Add') as HTMLButtonElement;
  subsAddBtn.type = 'button';
  subsAddBtn.dataset['testid'] = 'substitution-add';
  // A rule is stored by canonical KEY, so the typed ingredient must be one the
  // app knows — a rule that could never match is refused with words, not
  // silently stored (never a no-op control).
  const unknown = el('p', 'status sub-unknown');
  unknown.dataset['testid'] = 'substitution-unknown';
  unknown.hidden = true;
  const commitSub = (): void => {
    const from = fromInput.value.trim();
    const to = toInput.value.trim();
    if (from === '' || to === '') {
      fromInput.value = '';
      toInput.value = '';
      fromInput.focus();
      return;
    }
    const keyed = keyCookSubstitution(from, to, INGREDIENT_VOCABULARY);
    if (keyed === null) {
      unknown.textContent = `arecipe doesn’t know “${from}” as an ingredient yet — try the name the way a recipe would list it (e.g. “ground beef”, “milk”).`;
      unknown.hidden = false;
      fromInput.focus();
      return;
    }
    unknown.hidden = true;
    const merged = normalizeSubstitutions([...prefs.substitutions, keyed]);
    if (merged.length !== prefs.substitutions.length) {
      prefs = { ...prefs, substitutions: merged };
      persist();
      renderSubs();
    }
    fromInput.value = '';
    toInput.value = '';
    fromInput.focus();
  };
  subsAddBtn.addEventListener('click', commitSub);
  toInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commitSub();
    }
  });
  subsAddRow.append(fromInput, el('span', 'sub-chip-arrow', '⇄'), toInput, subsAddBtn);

  const alwaysRow = el('label', 'subs-always-row');
  const alwaysCb = document.createElement('input');
  alwaysCb.type = 'checkbox';
  alwaysCb.checked = prefs.alwaysApplySubstitutions;
  alwaysCb.dataset['testid'] = 'substitutions-always';
  alwaysCb.addEventListener('change', () => {
    prefs = { ...prefs, alwaysApplySubstitutions: alwaysCb.checked };
    persist();
  });
  alwaysRow.append(alwaysCb, document.createTextNode(' Always apply substitutions on recipe pages'));

  subsBlock.append(subsList, subsAddRow, unknown, alwaysRow);
  section.append(subsBlock);
  renderSubs();

  // --- AI shopper instructions ---
  const aiBlock = el('div', 'shopping-ai-block');
  aiBlock.append(el('h4', 'taste-bucket-title', 'AI shopper instructions'));
  aiBlock.append(
    el(
      'p',
      'status',
      'Added to the “AI shopper” copy — standing directions for a shopping agent. Example: “prefer versions we have bought before”.',
    ),
  );
  const textarea = document.createElement('textarea');
  textarea.className = 'ai-instructions';
  textarea.rows = 2;
  textarea.placeholder = 'prefer versions we have bought before';
  textarea.dataset['testid'] = 'ai-instructions';
  textarea.setAttribute('aria-label', 'AI shopper instructions');
  textarea.value = prefs.aiInstructions;
  textarea.addEventListener('change', () => {
    prefs = { ...prefs, aiInstructions: textarea.value };
    persist();
  });
  aiBlock.append(textarea);
  section.append(aiBlock);

  return section;
};

const main = async (): Promise<void> => {
  const app = document.getElementById('app');
  if (app === null) throw new Error('shell mount point #app missing');

  const content = el('section', 'panel');
  content.append(el('h2', 'page-title', 'Account'));
  const { provider, agent } = await bootSession();

  // The resolved handle feeds the danger zone's type-to-confirm challenge; it
  // upgrades from null once the DID document lands (the same resolution that
  // upgrades the "Signed in:" line below).
  let resolvedHandle: string | null = null;

  if (agent !== null && provider !== null) {
    const who = el('p', 'status session-status');
    who.dataset['testid'] = 'signed-in-did';
    // Show the DID immediately (works even if the handle never resolves); the
    // members load below resolves the DID document anyway, so we upgrade this to
    // "@handle · did:…" — the username linking to the Bluesky profile, with the
    // DID beside it — once it lands.
    who.textContent = `Signed in: ${agent.did ?? 'unknown'}`;
    content.append(who);

    // "Signed in since": the first time this device saw the session (stamped by
    // the boot flow — the OAuth library exposes no login time of its own).
    // Absent on the preview demo session and pre-stamp sessions; just omitted.
    const since = getSessionSince();
    if (since !== null) {
      const sinceLine = el(
        'p',
        'status session-status',
        `Signed in since ${since.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`,
      );
      sinceLine.dataset['testid'] = 'signed-in-since';
      content.append(sinceLine);
    }

    // Who's in your cookbook (Phase 6): the members list moved here from
    // Cookbook. The shared view resolves your starter cooks + Bluesky graph and
    // renders them paginated with source badges + a Settings link, in the same
    // .settings-section card as Taste. Loads after the shell mounts so the page
    // shows immediately; a failure degrades to a status line.
    const membersSection = el('section', 'settings-section account-members');
    membersSection.append(el('h3', 'section-title', 'Cooks you follow'));
    content.append(membersSection);
    const did = agent.did;
    if (did !== undefined) {
      void (async () => {
        try {
          const { pds, handle } = await retryOnce(() => resolveDidDoc(did));
          resolvedHandle = handle;
          if (handle !== null) {
            const profile = el('a', 'friend-link', handle) as HTMLAnchorElement;
            profile.href = `https://bsky.app/profile/${encodeURIComponent(handle)}`;
            profile.target = '_blank';
            profile.rel = 'noopener';
            who.replaceChildren(
              document.createTextNode('Signed in: '),
              profile,
              document.createTextNode(` · ${did}`),
            );
          }
          await mountMembersList(membersSection, { did, pds }, createReachPrefs().load(), { agent });
        } catch (err) {
          log.error('account', 'cookbook members load failed', { error: String(err) });
        }
      })();
    }

  } else {
    const signedOut = el('p', 'empty-state');
    signedOut.dataset['testid'] = 'account-signed-out';
    const signInLink = el('a', 'friend-link', 'Sign in') as HTMLAnchorElement;
    signInLink.href = './signin.html';
    signedOut.append(
      document.createTextNode('Not signed in — '),
      signInLink,
      document.createTextNode(' to manage your account.'),
    );
    content.append(signedOut);
  }

  // Taste preferences are device-local (no account needed), so they render for
  // everyone on the account page — signed in or out.
  content.append(renderTastePrefs());

  // Shopping-list preferences (staples + AI-shopper instructions) are likewise
  // device-local, so they render for everyone — signed in or out.
  content.append(renderShoppingPrefs());
  if (agent !== null) {
    const signedInDid = agent.did;
    content.append(
      renderIngredientAliasSync(agent, async () => {
        if (signedInDid === undefined) throw new Error('no signed-in account');
        return (await retryOnce(() => resolveDidDoc(signedInDid))).pds;
      }),
    );
  }

  // Publish-a-calendar is likewise device-local, so it renders for everyone
  // (configurable signed-out — the token/repo live in this browser). "Publish
  // now" needs a session to list your published plans; without one it publishes
  // an empty calendar. Rendering it unconditionally also makes it visible on the
  // read-only PR preview, which has no live sign-in.
  const listPublishedPlans = async (): Promise<LocalPlan[]> => {
    const signedInDid = agent?.did;
    if (signedInDid === undefined) return [];
    const { pds } = await retryOnce(() => resolveDidDoc(signedInDid));
    return listPdsPlans(pds, signedInDid);
  };
  content.append(renderCalendarPublishSection(createCalendarClient(), listPublishedPlans));

  // Release & version (signed releases D7): verify state, running version,
  // the version pin and install-only-verified toggles (device-local), and the
  // check-updates control + build facts migrated here from Settings (which
  // keeps a pointer). Device-local, so it renders signed in or out.
  content.append(
    renderReleasePanel({
      config: createReleaseConfig(),
      check: async () => {
        const running = await requestSwReleaseMeta();
        return checkOriginManifest({
          pubkeyHex: bakedPubkeyHex(),
          ...(running !== null ? { running } : {}),
        });
      },
      runningMeta: () => requestSwReleaseMeta(),
      buildInfo: async () => {
        try {
          const res = await fetch('./build-info.json');
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return (await res.json()) as BuildInfo;
        } catch (err) {
          log.warn('build', 'build-info.json missing or invalid', { error: String(err) });
          return null;
        }
      },
      updateRegistration: () => navigator.serviceWorker.getRegistration(),
      notifyConfigChanged: () => notifyReleaseConfigChanged(),
    }),
  );

  // Danger zone (plan 2026-07-16-5): sign out + "Delete all arecipe data",
  // LAST on the page — both need a session. The challenge text is the resolved
  // handle (the DID until resolution lands — never a free pass).
  if (agent !== null && provider !== null) {
    content.append(
      renderDangerZone({
        signOut: () => provider.signOut(),
        confirmText: () => resolvedHandle ?? agent.did ?? '',
        wipePds: (onProgress) => wipePdsArecipeData(agent, onProgress),
        wipeLocal: () => wipeLocalData(),
      }),
    );
  }

  pageView('page_account');
  mountShell(app, content);
  void mountBuildStamp(app);
  log.debug('shell', 'mounted', { page: 'account', signedIn: agent !== null });
  void registerServiceWorker();
};

void main();
