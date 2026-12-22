// Usage data page (usage.html, linked from Settings). Everything arecipe has counted on
// this device, the exact next report, what each counter means, and the switch that turns
// sharing off. The panel is the shared library's (`renderPanel` from croft-pwa/tally): it
// shows all of what usage counting holds, so this page adds only the title, a short
// introduction, whose promises these are, how the once-a-day words are made, arecipe's
// look, and where this build's reports go.

import { renderPanel } from 'croft-pwa/tally';
import { mountBuildStamp } from '../build-stamp.js';
import { log } from '../log.js';
import { mountShell } from '../nav.js';
import { registerServiceWorker } from '../sw-register.js';
import { pageView, usage } from '../tally/app.js';
import { REGISTRY } from '../tally/registry.js';

const el = (tag: string, className?: string, text?: string): HTMLElement => {
  const node = document.createElement(tag);
  if (className !== undefined) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const main = (): void => {
  const app = document.getElementById('app');
  if (app === null) throw new Error('shell mount point #app missing');

  const content = el('section', 'panel');
  const title = el('h2', 'page-title', 'Usage data');
  title.dataset['testid'] = 'usage-title';
  content.append(
    title,
    el(
      'p',
      undefined,
      'arecipe counts how the app is used: which screens are opened, which features are ' +
        'used, and roughly how long things take. A count is a name and a number. It never ' +
        'says which recipe, whose cookbook, what you typed, or who you are. Everything ' +
        'counted is on this page, along with exactly what the next report carries. ' +
        'Sharing is on unless you turn it off here.',
    ),
  );
  // Whose promises these are (owner's words, 2026-12-22): every sentence on this page is
  // about the usage receiver, not the host that serves the site.
  const scope = el(
    'p',
    undefined,
    'This page is about what the usage receiver gets and keeps. The host that serves these ' +
      'pages is separate, and sees what any web host sees.',
  );
  scope.dataset['testid'] = 'usage-scope';
  content.append(scope);

  // Counted before the panel is drawn, so this visit is in what the panel shows.
  pageView('page_usage');
  const { tally, sharing, destination } = usage();
  const panel = renderPanel({
    tally,
    sharing,
    registry: REGISTRY,
    destination: destination.label,
    requestNote: destination.requestNote,
    // False without a receiver: the panel then says a report was "logged", never "sent".
    delivers: destination.delivers,
    // The page title is the h2; the panel's sections sit under it.
    headingLevel: 3,
    classes: {
      section: 'settings-section',
      button: 'button',
      primaryButton: 'button button--primary',
      note: 'muted',
    },
  });
  // How the once-a-day words (place, browser, engine, system, device) are made. Owner's words.
  const words = el(
    'p',
    undefined,
    'Each of these is worked out on this device and reaches the usage receiver as a single ' +
      "word. The receiver never reads or stores the time zone or the browser's full description.",
  );
  words.dataset['testid'] = 'usage-words';
  content.append(panel.element, words);

  mountShell(app, content);
  void mountBuildStamp(app);
  log.debug('shell', 'mounted', { page: 'usage' });
  void registerServiceWorker();
};

main();
