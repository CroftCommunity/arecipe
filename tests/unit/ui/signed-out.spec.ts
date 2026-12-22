// @vitest-environment happy-dom
// The signed-out page for a signed-in surface (Cookbook, Menu): what the page
// is, a Sign in button that goes to the sign-in page, and one way onward that
// needs no account. One shape, so the two tabs cannot drift apart.
import { describe, expect, it } from 'vitest';
import { renderSignedOut } from '../../../src/ui/signed-out.js';

const gate = (): HTMLElement =>
  renderSignedOut({
    testid: 'cookbook-signed-out',
    signInTestid: 'cookbook-signin',
    lines: ['Your cookbook is the recipes you write.', 'Sign in to start yours.'],
    onward: { label: 'Browse recipes', href: './index.html', testid: 'go-browse' },
  });

describe('renderSignedOut', () => {
  it('says what the page is, one paragraph per line', () => {
    const paragraphs = [...gate().querySelectorAll('.signed-out-line')].map((p) => p.textContent);
    expect(paragraphs).toEqual(['Your cookbook is the recipes you write.', 'Sign in to start yours.']);
  });

  it('carries a Sign in button to the sign-in page, under the given testid', () => {
    const el = gate();
    expect(el.dataset['testid']).toBe('cookbook-signed-out');
    const signIn = el.querySelector<HTMLAnchorElement>('[data-testid="cookbook-signin"]')!;
    expect(signIn.textContent).toBe('Sign in');
    expect(signIn.getAttribute('href')).toBe('./signin.html');
    expect(signIn.classList.contains('button--primary')).toBe(true);
  });

  it('offers the way onward after the Sign in button', () => {
    const el = gate();
    const onward = el.querySelector<HTMLAnchorElement>('[data-testid="go-browse"]')!;
    expect(onward.textContent).toBe('Browse recipes');
    expect(onward.getAttribute('href')).toBe('./index.html');
    const signIn = el.querySelector('[data-testid="cookbook-signin"]')!;
    expect((signIn.compareDocumentPosition(onward) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0).toBe(true);
  });
});
