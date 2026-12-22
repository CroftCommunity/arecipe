// User guide content (user-guide.html). Pure DOM builder — no auth, no network —
// so the copy is unit-tested and the entry point (user-guide.ts) just wraps it
// in the nav shell. Cook-facing help for a stable UI: written to be accurate and
// honest rather than aspirational (the payoff of a UI that isn't moving), in
// the narrative voice of agents.md — prose that explains what a thing is FOR,
// not just where its button sits.
//
// Entries are an ordered list; each gets a TOC anchor. Screenshots live in
// assets/guide/ and are regenerated from staged data by tools/guide-shots.mjs —
// rerun that after a visual change so the guide never shows a UI that no
// longer exists.

const el = (tag: string, className?: string, text?: string): HTMLElement => {
  const node = document.createElement(tag);
  if (className !== undefined) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

type GuideEntry = {
  testid: string;
  title: string;
  /** Short label for the table of contents. */
  toc: string;
  /** Rendered as the entry's build function so an entry can mix prose, lists,
   *  screenshots, and notes. */
  build: (entry: HTMLElement) => void;
};


const strong = (lead: string, rest: string): DocumentFragment => {
  const frag = document.createDocumentFragment();
  frag.append(el('strong', undefined, lead), document.createTextNode(rest));
  return frag;
};

/** A paragraph assembled from strings and inline nodes (links, <strong>). */
const p = (...parts: (string | Node)[]): HTMLElement => {
  const node = el('p');
  for (const part of parts) {
    node.append(typeof part === 'string' ? document.createTextNode(part) : part);
  }
  return node;
};

const link = (href: string, text: string): HTMLAnchorElement => {
  const a = el('a', undefined, text) as HTMLAnchorElement;
  a.href = href;
  return a;
};

/** A guide screenshot: fluid (mobile-fit guards 320px), bordered, captioned. */
const shot = (name: string, alt: string, caption: string): HTMLElement => {
  const fig = el('figure', 'guide-shot');
  const img = el('img') as HTMLImageElement;
  img.src = `./assets/guide/${name}.jpg`;
  img.alt = alt;
  img.loading = 'lazy';
  fig.append(img, el('figcaption', undefined, caption));
  return fig;
};

const blueskyEntry: GuideEntry = {
  testid: 'guide-entry-bluesky',
  title: 'First, the shape of the thing: arecipe runs on Bluesky',
  toc: 'Runs on Bluesky',
  build: (entry) => {
    entry.append(
      p(
        'arecipe has no server of its own holding accounts or recipes. When you sign in, you sign in with an ',
        'account from an atmo provider — a Personal Data Server provider in the ',
        'open social Atmosphere; Bluesky is one of many — because the network ',
        '(the AT Protocol) gives every account its own small, public data store. Everything you publish through arecipe — recipes, likes, ',
        'comments, published meal plans — is saved there, in your account, not ',
        'on some arecipe database. That has three consequences worth knowing.',
      ),
      p(
        strong(
          'Your recipes stay yours. ',
          'They live with your account, so if arecipe vanished tomorrow, your ' +
            'recipes wouldn’t. Any other app on the network can read them, and ' +
            'you can take them anywhere.',
        ),
      ),
      p(
        strong(
          'Published means public. ',
          'The network’s data stores are world-readable by design. Publish a ' +
            'recipe, like one, comment on one — anyone can see it. Drafts and ' +
            'everything you do signed out stay in your browser only.',
        ),
      ),
      p(
        strong('Your password never touches arecipe. ', 'Signing in bounces you to your '),
        'own account’s sign-in page and back; arecipe only ever receives ',
        'permission, never credentials. Don’t have a Bluesky account? Browsing, ',
        'drafting, and meal planning all work without one — an account is only ',
        'needed to publish and to sync across devices. (A fuller “Why Bluesky?” ',
        'page is planned; this is the short version.)',
      ),
    );
  },
};

const browseEntry: GuideEntry = {
  testid: 'guide-entry-browse',
  title: 'Browse: the open shelf',
  toc: 'Browse',
  build: (entry) => {
    entry.append(
      p(
        'Browse is the front page, and it needs no account: a feed of recipes ',
        'read straight from cooks’ own accounts. Out of the box it shows the ',
        'starter pack — a few cooks we curate to keep the shelf stocked — plus ',
        'any cooks you’ve added yourself. (You can turn starter cooks off one ',
        'by one in ',
        link('./settings.html', 'Settings'),
        '.)',
      ),
      shot(
        'browse',
        'The Browse feed on a phone: search box, + Cook button, Tiles/Details toggle, and recipe cards with photos',
        'Browse, signed out — the feed is yours before you have an account.',
      ),
      p(
        'The search box reaches inside the recipes: type “feta” and you’ll get ',
        'every recipe that lists it in the ingredients, not just ones with it in ',
        'the title — close-enough spellings work too, and so do other names for ',
        'the same thing: “scallion” finds recipes that say green onions, ',
        '“garbanzo” finds chickpeas. Tiles and Details are two ',
        'views of the same feed; tap any card to open the recipe. When a cook ',
        'has published several versions of one dish, they collapse into a ',
        'single card with a “versions” badge that opens a side-by-side compare. ',
        'The ↑ button exports whatever the feed is currently showing to a file.',
      ),
    );
  },
};

const addCookEntry: GuideEntry = {
  testid: 'guide-entry-add-cook',
  title: 'Adding a cook',
  toc: 'Add a cook',
  build: (entry) => {
    entry.append(
      p(
        'The feed is a shelf you curate. Tap ',
        el('strong', undefined, '+ Cook'),
        ' on Browse and start typing a handle — suggestions appear as you type. ',
        'Pick one and you get a preview of just that cook’s recipes; if you like ',
        'what you see, tap ',
        el('strong', undefined, 'Follow'),
        ' and their recipes join your feed from then on. ',
        '“← Feed” takes you back without following.',
      ),
      p(
        'Honesty about where that list lives: follows made on Browse are kept ',
        'on this device. Sign in and the ',
        link('./account.html', 'Account page'),
        ' can publish them to your account — after that, any device you sign ',
        'in on picks up the same cooks, and each row there has an Unfollow.',
      ),
    );
  },
};

const filtersEntry: GuideEntry = {
  testid: 'guide-entry-filters',
  title: 'Filtering — and your standing tastes',
  toc: 'Filters & tastes',
  build: (entry) => {
    entry.append(
      p(
        'Two kinds of narrowing, deliberately separate. The ',
        el('strong', undefined, 'Filters ▾'),
        ' popover holds the in-the-moment kind: photos only and meal (breakfast, ',
        'dinner…). ',
        el('strong', undefined, 'Cuisine ▾'),
        ' beside it lists the cuisines, and ',
        el('strong', undefined, 'In season ▾'),
        ' lists what is in season right now among the recipes — tick one to see ',
        'only the recipes that use it. Browse opens on photos only; untick it to ',
        'see every recipe (signed in, that choice is remembered). The count stays ',
        'honest while you filter — “2 of 4 recipes” means two shown, four on the ',
        'shelf — and one reset tap brings everything back.',
      ),
      shot(
        'filters',
        'The Filters popover open over the Browse feed, with Photos only and Meal checkboxes and “dinner” ticked',
        'The Filters popover: the count outside stays honest — “2/4”.',
      ),
      p(
        'The standing kind lives in the ',
        link('./account.html#diet-preference', 'Taste section of your Account page'),
        ' and applies everywhere, signed in or out. ',
        el('strong', undefined, '“Only show me”'),
        ' is your dietary line — vegetarian, vegan, gluten-free, dairy-free, ',
        'low-carb — and ',
        el('strong', undefined, '“Never show me”'),
        ' is for the meals and cuisines you simply don’t want. Recipes that ',
        'fall outside them are quietly hidden app-wide — Browse, the meal ',
        'planner’s palette, all of it — not flagged or badged. The counts and ',
        'filter options reflect what’s left, so the app never dangles a filter ',
        'that could only come up empty.',
      ),
    );
  },
};

const cookbookEntry: GuideEntry = {
  testid: 'guide-entry-cookbook',
  title: 'Your Cookbook — and handing someone the whole thing',
  toc: 'Cookbook',
  build: (entry) => {
    entry.append(
      p(
        'The Cookbook tab is your collection: the recipes you’ve published and ',
        'the ones you’ve ',
        el('strong', undefined, 'Liked'),
        ' (tap the heart on any recipe to collect it). The Mine / Liked / Both ',
        'switch picks the slice; New Recipe starts a fresh one in the editor.',
      ),
      shot(
        'cookbook',
        'A shared cookbook viewed without signing in: a banner reads “Viewing arecipe.bsky.social’s shared cookbook” above the recipe list',
        'A shared cookbook, opened cold — no account needed to read it.',
      ),
      p(
        'The share icon beside the “Cookbook” heading is the big one: it hands ',
        'over your ',
        el('strong', undefined, 'entire cookbook as a single link'),
        '. Anyone who opens it sees your recipes and your likes — readable in ',
        'any browser, no account, because it’s all public records read straight ',
        'from your data store. It’s the closest thing arecipe has to lending ',
        'someone the family recipe box.',
      ),
    );
  },
};

const openRecipeEntry: GuideEntry = {
  testid: 'guide-entry-open-recipe',
  title: 'Opening a recipe',
  toc: 'Open a recipe',
  build: (entry) => {
    entry.append(
      p(
        'A recipe is a real page with its own address — every one can be linked, ',
        'bookmarked, and shared. Top to bottom: the photo (with the ',
        'photographer’s credit on it, when the image carries one), the title, a ',
        'time chip, the description, then ingredients and steps — each with a ⧉ ',
        'button that copies the list. The share icon beside the title opens ',
        'your phone’s share sheet, or copies the link on a desktop.',
      ),
      shot(
        'recipe',
        'A recipe page: photo with credit overlay, Reference and Focus buttons, title with share icon, time chip, description, and ingredients list',
        'A recipe page — photo credit, focus + reference buttons, share icon by the title.',
      ),
      p(
        'The quiet line at the bottom — “as published by … · fingerprint ',
        'matches” — is arecipe checking the copy you’re reading against what ',
        'the author actually published. Because there’s no server in the ',
        'middle, the app verifies each record itself; a copy that doesn’t match ',
        'gets a rust “ALTERED?” stamp instead of a quiet pass. You’ll likely ',
        'never see one — but that’s the machinery that makes a shared link ',
        'trustworthy.',
      ),
    );
  },
};

const substitutionsEntry: GuideEntry = {
  testid: 'guide-entry-substitutions',
  title: 'Swaps, suggestions, and teaching arecipe an ingredient',
  toc: 'Swaps',
  build: (entry) => {
    entry.append(
      p(
        'arecipe knows about a thousand ingredients by name, and it reads each ',
        'line of a recipe to work out which one it means — “2 cloves garlic, ',
        'minced” is garlic, “1 tsp smoked paprika” is paprika, the smoked kind. ',
        'That’s what lets Browse match a recipe however the cook phrased it, ',
        'and it’s what swaps are built on.',
      ),
      p(
        strong('Your swaps. ', ''),
        'On the ',
        link('./account.html', 'Account'),
        ' page, under Substitutions ⇄, say what you’d rather use: ground ',
        'hamburger → ground turkey, milk → oat milk. A swap follows the ',
        'ingredient, not the spelling: “flour” swaps “2 cups flour” but leaves ',
        '“bread flour” alone, and “smoked paprika → chipotle” touches only the ',
        'smoked kind. Then on any recipe, tick ',
        strong('Apply ⇄', ''),
        ' above the ingredients: matched lines show the original struck through ',
        'with your swap beside it, amounts and prep kept. Tick “Always apply” on ',
        'Account and every recipe opens that way. Your shopping list swaps them ',
        'in without asking.',
      ),
      p(
        strong('Suggestions. ', ''),
        'With Apply ⇄ on, lines the little open book has a classic stand-in for ',
        'get one beside them — “⇄ or: 2 tablespoons flour” for a tablespoon of ',
        'cornstarch. They’re suggestions, not swaps: nothing is struck through, ',
        'and nothing is scaled for you.',
      ),
      p(
        strong('Teaching it an ingredient. ', ''),
        'When a recipe lists something arecipe doesn’t recognise, a small ',
        strong('?', ''),
        ' sits beside the line. Tap it, pick what the ingredient is from the ',
        'list of ones it knows, and confirm. From then on, on this device, that ',
        'line is understood — swaps apply to it and Browse matches it. ',
        link('./settings.html', 'Settings'),
        ' keeps the list of what you’ve taught it, with a copy button so you can ',
        'send them in for everyone. If you type a name it doesn’t know, it says ',
        'so rather than storing a rule that could never work.',
      ),
    );
  },
};

const focusEntry: GuideEntry = {
  testid: 'guide-entry-focus',
  title: 'Focus mode: the propped-up-phone view',
  toc: 'Focus mode',
  build: (entry) => {
    entry.append(
      p(
        'The ',
        el('strong', undefined, '⛶ Focus'),
        ' button under the photo strips the page down to what you need at the ',
        'counter: title, photo, ingredients, steps — larger type, nothing else. ',
        'It’s for the phone propped against the flour jar and read at arm’s ',
        'length, mid-recipe, with wet hands. Tap ',
        el('strong', undefined, '✕ Exit focus'),
        ' (or press Esc) to come back.',
      ),
      shot(
        'focus',
        'Focus mode: just the recipe title, photo, ingredients and instructions in large type on a plain background',
        'Focus mode — the whole recipe, larger, and nothing else.',
      ),
    );
  },
};

const referenceEntry: GuideEntry = {
  testid: 'guide-entry-reference',
  title: 'The little open book',
  toc: 'Reference icon',
  build: (entry) => {
    entry.append(
      p(
        'Next to the Focus button sits an open-book icon. It opens ',
        link('./reference.html', 'Kitchen References'),
        ' — the conversion charts you’d once have taped inside a cupboard door: ',
        'weights and measures, ingredient substitutions, can sizes, and roasting ',
        'charts for meat and poultry. It’s a static page that works offline and ',
        'needs no account, and each section has its own # link if you want to ',
        'send someone straight to, say, the substitutions.',
      ),
      shot(
        'reference',
        'The Kitchen References page: a Weights & Measures table of teaspoon, tablespoon and cup equivalents',
        'Kitchen References — conversions, substitutions, can sizes, roasting charts.',
      ),
    );
  },
};

const funFactsEntry: GuideEntry = {
  testid: 'guide-entry-funfacts',
  title: '“Did you know?” fun facts',
  toc: 'Fun facts',
  build: (entry) => {
    entry.append(
      p(
        'Some recipes carry a small fact or two — the kind of thing a cook ',
        'mentions while you both wait for the water to boil. They show up in a ',
        '“Did you know?” box under the recipe (and pooled across versions on a ',
        'dish’s compare page), with a Next button when there’s more than one.',
      ),
      p(
        'They’re on by default. If they’re not your thing, untick ',
        el('strong', undefined, '“Include fun facts”'),
        ' in the Social section of ',
        link('./settings.html', 'Settings'),
        ' and they disappear everywhere.',
      ),
    );
  },
};

const hideEntry: GuideEntry = {
  testid: 'guide-entry-hide',
  title: 'Hiding a recipe',
  toc: 'Hide a recipe',
  build: (entry) => {
    entry.append(
      p(
        'Your feed, your call. If a recipe you never want to see again keeps ',
        'appearing, open it and use ',
        el('strong', undefined, 'Hide'),
        ' in the footer (it asks you to confirm). The recipe drops out of your ',
        'feeds — Browse, search, everywhere — but nothing happens to the ',
        'author’s copy: hiding is kept on this device and affects only what ',
        'you see.',
      ),
      p(
        'Changed your mind? The same spot on the recipe shows ',
        el('strong', undefined, 'Unhide'),
        ', and ',
        link('./settings.html', 'Settings'),
        ' keeps a “Hidden recipes” list so nothing hidden is ever lost — one ',
        'tap there restores any of them.',
      ),
    );
  },
};

const commentsEntry: GuideEntry = {
  testid: 'guide-entry-comments',
  title: 'Comments',
  toc: 'Comments',
  build: (entry) => {
    entry.append(
      p(
        'Every recipe has a comment thread — tips, substitutions that worked, ',
        '“made this for Sunday dinner” notes. Sign in to post or reply; a ',
        'comment you write is a public record saved in your account, like ',
        'everything else here.',
      ),
      shot(
        'comments',
        'A recipe’s comment thread showing one comment from the author and a “Sign in on Alchemy to join the conversation” note',
        'Comments under a recipe, read without an account.',
      ),
      p(
        'A word on scope, because it’s different from big social apps: with no ',
        'central server there is no all-seeing comment index. You see comments ',
        'from the recipe’s author and from the cooks in your own cookbook — ',
        'the people you’ve chosen — not from the entire internet. And if you’d ',
        'rather cook in silence, “Hide comments” in Settings → Social turns the ',
        'whole section off.',
      ),
    );
  },
};

const mealsEntry: GuideEntry = {
  testid: 'guide-entry-meals',
  title: 'Meals: planning your weeks',
  toc: 'Meal planner',
  build: (entry) => {
    entry.append(
      p(
        'The Meals tab pairs a palette of recipes with a week of days. The ',
        'palette draws from ',
        el('strong', undefined, 'My Cookbook'),
        ' or ',
        el('strong', undefined, 'Browse'),
        ' — and placing is tap-first: tap a recipe, then tap a day. (On a ',
        'desktop you can drag instead, including moving a placed meal between ',
        'days.) A day holds several meals, up to the “Recipes per day” cap you ',
        'set, and each meal is labeled by its recipe’s own type — breakfast, ',
        'dinner — so the week reads like a menu.',
      ),
      shot(
        'meals',
        'The Meals planner: a recipe palette above a Week 1 row of day columns with placed meals, and a dated calendar below',
        'A planned week — palette on top, days below, real dates once anchored.',
      ),
      p(
        strong('Weeks are the working unit. ', '+ Add appends a blank week (up to six), and '),
        '⧉ Repeat doubles the plan — every planned week, meals included — which ',
        'is how a fortnight’s rotation becomes a month in one tap. Set ',
        '“Starts” and the whole plan snaps to real dates (any picked date ',
        'snaps to its week’s Monday), with a ',
        'calendar underneath showing it day by day.',
      ),
      p(
        'All of this works signed out — the plan simply lives in your browser. ',
        'Signed in, your working plan also follows your account, so it’s ',
        'waiting for you on the next device.',
      ),
    );
  },
};

const mealPublishEntry: GuideEntry = {
  testid: 'guide-entry-meal-publish',
  title: 'Publishing a plan',
  toc: 'Publish a plan',
  build: (entry) => {
    entry.append(
      p(
        el('strong', undefined, 'Publish'),
        ' turns the working plan into a share link. Anyone who opens it — ',
        'account or not — sees a clean, read-only calendar of the plan, every ',
        'meal linking to its recipe. Like everything published, the plan ',
        'becomes a public record in your account; the link works as long as ',
        'the record exists.',
      ),
      p(
        'The ',
        el('strong', undefined, 'Published'),
        ' page lists your published plans: edit one (changes stay private ',
        'until you publish again, and the share link survives the update) or ',
        'delete it. By default the planner starts you on a fresh plan after ',
        'publishing, so later tinkering never silently rewrites a link you’ve ',
        'already sent to the family.',
      ),
      p(
        'For the ambitious: published plans can also feed a subscribable ',
        'calendar — your meal plan appearing in Google Calendar and friends. ',
        'It takes some one-time GitHub setup, and two honesties are worth ',
        'knowing up front. The calendar refreshes on your calendar app’s own ',
        'schedule — Google’s can take hours — so it catches up rather than ',
        'updating live. And the GitHub repository it writes to must keep ',
        'Actions enabled, or the file updates while the published calendar ',
        'quietly freezes. The ',
        link('./calendar-setup.html', 'calendar setup page'),
        ' walks through all of it.',
      ),
    );
  },
};

const shoppingEntry: GuideEntry = {
  testid: 'guide-entry-shopping',
  title: 'Shopping lists',
  toc: 'Shopping lists',
  build: (entry) => {
    entry.append(
      p(
        'The 🛒 button — on your planner and on any shared plan — turns ',
        'scheduled meals into a shopping list. Pick the range (dates on a dated ',
        'plan, week numbers otherwise) and read it two ways: ',
        el('strong', undefined, 'By recipe'),
        ', each recipe’s ingredients as written, with amounts scaled when a ',
        'recipe is scheduled twice; or ',
        el('strong', undefined, 'Combined'),
        ', everything rolled into one list with quantities summed.',
      ),
      shot(
        'shopping',
        'The shopping list panel on the Combined tab: date range pickers, By recipe / Combined tabs, and an aggregated ingredient list',
        'The Combined view — one list for the week, quantities summed.',
      ),
      p(
        'The aggregation is deliberately cautious: it never guesses. Metric and ',
        'imperial amounts are never converted into each other, a line the ',
        'parser can’t confidently combine is flagged (⚑) or kept verbatim ',
        'under “As listed”, and a recipe whose ingredients can’t be fetched is ',
        'named rather than silently dropped. Any swaps you set on Account ',
        '(ground hamburger → ground turkey, say) are applied here without ',
        'asking, before the amounts are summed, so you shop for what you ',
        'actually want. Copy the list or download it as a file and take it ',
        'to the shop.',
      ),
    );
  },
};

/** Layer B (RUN-GUIDE-HELPER): hand-written alternate phrasings per section —
 *  three to six questions a real person would actually type — folded into the
 *  guide-helper index (rendered onto each entry as `data-phrasings`, read by
 *  src/guide/model.ts). Authored here, beside the prose, so they can't drift
 *  from the section they describe. On a bounded help corpus this routinely beats
 *  semantic search; keep them phrased as questions, not keyword lists. */
export const GUIDE_PHRASINGS: Record<string, string[]> = {
  'guide-entry-bluesky': [
    'why does arecipe use bluesky',
    'where is my recipe data stored',
    'does arecipe have a server of its own',
    'who can read the recipes I publish',
    'do I have to give arecipe my login',
  ],
  'guide-entry-browse': [
    'what is the browse feed',
    'how do I find recipes without an account',
    'how do I search recipes',
    'how do I search for recipes by ingredient',
    'how do I export what the feed is showing',
  ],
  'guide-entry-add-cook': [
    'how do I add a new cook',
    'how do I look up a cook by their handle',
    'where do my follows get saved',
    'how do I unfollow a cook',
  ],
  'guide-entry-filters': [
    'how do I filter recipes by cuisine',
    'how do I set my dietary preferences',
    'how do I hide meals I do not eat',
    'how do I show only recipes with photos',
    'how do I see recipes without photos',
    'how do I find recipes with what is in season',
  ],
  'guide-entry-cookbook': [
    'what is my cookbook',
    'how do I collect a recipe I like',
    'how do I give someone my whole recipe collection',
    'where do the recipes I published live',
  ],
  'guide-entry-open-recipe': [
    'how do I copy a recipe’s ingredients',
    'what does the altered stamp on a recipe mean',
    'how do I know a shared recipe is authentic',
    'how do I send a recipe to a friend',
  ],
  'guide-entry-focus': [
    'how do I get a bigger view while cooking',
    'how do I strip a recipe down to just the steps',
    'how do I leave focus mode',
  ],
  'guide-entry-reference': [
    'where are the cooking conversion charts',
    'how many teaspoons are in a tablespoon',
    'where is the meat roasting chart',
    'how do I swap one ingredient for another',
  ],
  'guide-entry-funfacts': [
    'what are the did you know boxes',
    'how do I disable recipe trivia',
    'where do the fun facts come from',
  ],
  'guide-entry-hide': [
    'how do I stop a recipe from showing up',
    'how do I get a hidden recipe back',
    'does hiding a recipe delete the author’s copy',
  ],
  'guide-entry-comments': [
    'how do I reply to a comment',
    'why can I not see every comment on a recipe',
    'how do I turn comments off',
  ],
  'guide-entry-meals': [
    'how do I build a weekly menu',
    'how do I place a recipe onto a day',
    'how do I repeat a week of meals',
    'how do I add another week to my plan',
  ],
  'guide-entry-meal-publish': [
    'how do I share my meal plan with my family',
    'how do I subscribe to my plan as a calendar',
    'how do I edit a plan I already published',
    'how do I see my meals in google calendar',
  ],
  'guide-entry-shopping': [
    'how do I get a grocery list from my meals',
    'how do I combine ingredients into one list',
    'how do I make a shopping list for a whole week',
  ],
  'guide-entry-usage': [
    'is my usage tracked',
    'what usage data is counted',
    'how do I stop usage data being sent',
    'where can I see what the app sends',
  ],
  'guide-entry-substitutions': [
    'how do I swap an ingredient for one I prefer',
    'how do I substitute ground beef with ground turkey everywhere',
    'what does the apply arrows button do on a recipe',
    'what is the question mark next to an ingredient',
    'arecipe does not recognise an ingredient in my recipe',
    'what can I use instead of cornstarch',
  ],
};

/** Ordered guide entries: the Bluesky explainer leads, then Browse-to-Meals in
 *  the order a new cook meets them. Append future topics here. */
const usageEntry: GuideEntry = {
  testid: 'guide-entry-usage',
  title: 'What arecipe counts about how it is used',
  toc: 'Usage data',
  build: (entry) => {
    entry.append(
      p(
        'arecipe keeps a simple tally of how the app is used: which screens are ',
        'opened, which features are used, and roughly how long things take to ',
        'appear. Each tally is a name and a number, added up on this device. It ',
        'never records which recipe you opened, whose cookbook you looked at, what ',
        'you typed, or who you are. It also counts, once a day, roughly where in the ',
        'world and on what kind of browser and device the app is used, each as a single ',
        'word worked out on this device. arecipe.app sends those totals, and only those, to ',
        'a small receiver that adds them up with everyone else’s.',
      ),
      p(
        'Nothing has to be taken on trust. ',
        link('./usage.html', 'Usage data'),
        ' (also linked from ',
        link('./settings.html', 'Settings'),
        ') shows every counter with a plain description, everything counted on ',
        'this device, and the exact report that will be sent next. The totals are ',
        'shared by default, with nothing in them about you. One button there lets ',
        'you turn sharing off; another clears what is stored.',
      ),
    );
  },
};

export const GUIDE_ENTRIES: GuideEntry[] = [
  blueskyEntry,
  browseEntry,
  addCookEntry,
  filtersEntry,
  cookbookEntry,
  openRecipeEntry,
  substitutionsEntry,
  focusEntry,
  referenceEntry,
  funFactsEntry,
  hideEntry,
  commentsEntry,
  mealsEntry,
  mealPublishEntry,
  shoppingEntry,
  usageEntry,
];

export const renderUserGuide = (): HTMLElement => {
  const content = el('section', 'panel');
  content.append(el('h2', 'page-title', 'User guide'));
  const title = content.querySelector('.page-title') as HTMLElement;
  title.dataset['testid'] = 'user-guide-title';
  content.append(
    el(
      'p',
      'status',
      'How to get the most out of arecipe — what each page is for, and how the ' +
        'pieces fit together.',
    ),
  );

  // The question box mounts here (src/pages/user-guide.ts, after render): ask a
  // question, land on the exact section. Empty in the DOM builder so the copy
  // stays unit-testable and the index is built from the rendered sections below.
  const helperSlot = el('div', 'guide-helper-slot');
  helperSlot.dataset['testid'] = 'guide-helper-slot';
  content.append(helperSlot);

  const toc = el('nav', 'guide-toc');
  toc.dataset['testid'] = 'guide-toc';
  toc.setAttribute('aria-label', 'Guide topics');
  const tocList = el('ul');
  for (const entry of GUIDE_ENTRIES) {
    const li = el('li');
    li.append(link(`#${entry.testid}`, entry.toc));
    tocList.append(li);
  }
  toc.append(tocList);
  content.append(toc);

  for (const entry of GUIDE_ENTRIES) {
    const box = el('section', 'guide-entry');
    box.dataset['testid'] = entry.testid;
    box.id = entry.testid;
    // Layer B phrasings ride along as data for the guide-helper index (invisible
    // in the rendered guide; read by src/guide/model.ts as `data-phrasings`).
    box.dataset['phrasings'] = JSON.stringify(GUIDE_PHRASINGS[entry.testid] ?? []);
    box.append(el('h3', 'section-title', entry.title));
    entry.build(box);
    content.append(box);
  }
  return content;
};
