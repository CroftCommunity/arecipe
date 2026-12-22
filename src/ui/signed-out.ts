// The signed-out page for a signed-in surface (Cookbook, Menu): what the page
// is, a Sign in button, and one way onward that needs no account. One shape for
// both tabs (owner report 2026-12-22: Cookbook bounced to Browse, and Menu said
// "sign in" with no button to do it).

const el = (tag: string, className?: string, text?: string): HTMLElement => {
  const node = document.createElement(tag);
  if (className !== undefined) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export const renderSignedOut = (opts: {
  testid: string;
  signInTestid: string;
  /** What the page is and what signing in gets you — one paragraph each. */
  lines: readonly string[];
  /** Where a visitor can go without an account. */
  onward: { label: string; href: string; testid?: string };
}): HTMLElement => {
  const gate = el('div', 'empty-state signed-out');
  gate.dataset['testid'] = opts.testid;
  const signIn = el('a', 'button button--primary', 'Sign in') as HTMLAnchorElement;
  signIn.href = './signin.html';
  signIn.dataset['testid'] = opts.signInTestid;
  const onward = el('a', 'friend-link', opts.onward.label) as HTMLAnchorElement;
  onward.href = opts.onward.href;
  if (opts.onward.testid !== undefined) onward.dataset['testid'] = opts.onward.testid;
  const actions = el('p', 'signed-out-actions');
  actions.append(signIn, onward);
  gate.append(...opts.lines.map((line) => el('p', 'signed-out-line', line)), actions);
  return gate;
};
