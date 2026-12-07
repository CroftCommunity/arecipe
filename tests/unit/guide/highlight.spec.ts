// @vitest-environment happy-dom
// Arriving at a guide section: the section is highlighted, and the caller is told when a
// reader JUMPS to one (a hash change), which the page counts as "a guide section opened".
// Opening the guide by a deep link is an arrival, not a jump.
import { beforeEach, describe, expect, it } from 'vitest';
import { wireGuideHighlight } from '../../../src/guide/question-box.js';

const section = (id: string, isEntry = true): void => {
  const node = document.createElement('section');
  node.id = id;
  if (isEntry) node.className = 'guide-entry';
  node.scrollIntoView = () => undefined;
  document.body.append(node);
};
const go = (hash: string): void => {
  location.hash = hash;
  window.dispatchEvent(new Event('hashchange'));
};

describe('highlight on arrival', () => {
  beforeEach(() => {
    document.body.replaceChildren();
    location.hash = '';
  });

  it('a cold deep link is highlighted and is not a jump', () => {
    section('guide-entry-browse');
    location.hash = '#guide-entry-browse';
    let jumps = 0;
    wireGuideHighlight({ onJump: () => (jumps += 1) });
    expect(document.getElementById('guide-entry-browse')?.classList.contains('guide-target')).toBe(true);
    expect(jumps).toBe(0);
  });

  it('each change to a section’s anchor is one jump; an anchor that is not a section is none', () => {
    section('guide-entry-browse');
    section('guide-entry-meals');
    section('somewhere-else', false);
    let jumps = 0;
    wireGuideHighlight({ onJump: () => (jumps += 1) });
    go('#guide-entry-meals');
    expect(jumps).toBe(1);
    expect(document.getElementById('guide-entry-meals')?.classList.contains('guide-target')).toBe(true);
    go('#somewhere-else');
    go('#no-such-id');
    go('');
    expect(jumps).toBe(1);
    go('#guide-entry-browse');
    expect(jumps).toBe(2);
  });

  it('works with no caller listening', () => {
    section('guide-entry-browse');
    wireGuideHighlight();
    expect(() => go('#guide-entry-browse')).not.toThrow();
  });
});
