// @vitest-environment happy-dom
// The share button tells its caller each time it is used (the caller counts it:
// src/tally/app.ts `used('feature_share')`). It says so at the click, whether or not the
// share sheet is then dismissed or the clipboard refuses.
import { describe, expect, it } from 'vitest';
import { renderShareButton } from '../../../src/share/button.js';

const options = { url: 'https://arecipe.app/recipe.html?u=x', title: 'Soup', label: 'Share', ariaLabel: 'Share this recipe', testid: 'share' };

describe('the share button', () => {
  it('reports each click to its caller, once', () => {
    let uses = 0;
    const button = renderShareButton({ ...options, onUse: () => (uses += 1) });
    button.click();
    expect(uses).toBe(1);
    button.click();
    button.click();
    expect(uses).toBe(3);
  });

  it('works with no caller listening', () => {
    expect(() => renderShareButton(options).click()).not.toThrow();
  });
});
