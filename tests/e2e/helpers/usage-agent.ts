// What the usage e2e suites tell the browser to call itself, so the once-a-day words are
// the same on every machine that runs them (headless Chromium says "Macintosh" on a Mac and
// "Linux" in CI). The words are worked out by hand from the contract's rule tables (croft-pwa
// docs/TALLY-CONTRACT.md § 2), never by calling the library.
//
// Chrome on desktop Linux: no `Edg`, none of the other-browser marks, no `Firefox/`, then
// `Chrome/` → chrome. No `Android`, no iPhone/iPad, no `Windows`, no `Macintosh`, no `CrOS`,
// then `Linux` → linux. Not iOS, no `Gecko/` (only "like Gecko"), `Chrome/` → chromium.
// No phone or tablet mark → desktop.
export const LINUX_CHROME =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/** The time zone the suites set. Portugal is in the United Nations' Southern Europe. */
export const LISBON = 'Europe/Lisbon';

/** One name of each once-a-day kind, in the order the library counts them. */
export const DAILY_NAMES = [
  'active_place__southern_europe',
  'active_browser__chrome',
  'active_engine__chromium',
  'active_system__linux',
  'active_device__desktop',
] as const;

// Firefox on an Android phone: `Firefox/` → firefox. `Android` → android. `Gecko/` and
// `Firefox/` → gecko. `Android` and `Mobile` → phone.
export const ANDROID_FIREFOX = 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0';
export const ANDROID_FIREFOX_NAMES = [
  'active_place__southern_europe',
  'active_browser__firefox',
  'active_engine__gecko',
  'active_system__android',
  'active_device__phone',
] as const;

/** The owner-approved sentence for each once-a-day counter, as the page shows it. */
export const DAILY_SENTENCES: Readonly<Record<string, string>> = {
  active_place:
    "That the app was used on a given day, and in which of seventeen parts of the world, taken from this device's time zone setting (never from its address).",
  active_browser:
    'That the app was used on a given day, and in which kind of browser (Chrome, Safari, Firefox, Edge or another), with no version.',
  active_engine:
    'That the app was used on a given day, and on which browser engine (Chromium, WebKit, Gecko or another), with no version.',
  active_system:
    'That the app was used on a given day, and on which kind of system (Android, iOS, Windows, macOS, Linux or another), with no version.',
  active_device: 'That the app was used on a given day, and whether on a phone, a tablet or a desktop.',
};
