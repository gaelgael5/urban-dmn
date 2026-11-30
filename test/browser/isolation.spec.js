/**
 * Style isolation and theming, against the BUILT artifact
 * (`npm run build` must have run): a hostile framework-free page
 * displays the editor without altering it, and without being
 * altered by it; themes switch live; floating panels portaled to
 * document.body stay styled.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  applyTheme, KIE_THEME, OSSIE_THEME, provideEditorCss
} from '../../dist/urban-dmn.js';
import builtCss from '../../dist/urban-dmn.css?raw';
import loanApproval from '../fixtures/loan-approval.dmn?raw';

// the Vite dev server serves the built CSS as a JS module, so the
// component cannot fetch it next to its own module as it does in
// production: hand it over explicitly (public API)
provideEditorCss(builtCss);

async function until(condition, { timeout = 15000, step = 100 } = {}) {
  const start = Date.now();
  for (;;) {
    const value = condition();
    if (value) {
      return value;
    }
    if (Date.now() - start > timeout) {
      throw new Error('condition not met within ' + timeout + 'ms');
    }
    await new Promise((resolve) => setTimeout(resolve, step));
  }
}

let hostile;
let paragraph;
let element;

beforeEach(() => {
  // a host page with aggressive styles of its own
  hostile = document.createElement('style');
  hostile.textContent = `
    * { font-family: serif !important; color: rgb(255, 0, 0) !important; }
    p { margin: 17px; letter-spacing: 3px; }
  `;
  document.head.appendChild(hostile);

  paragraph = document.createElement('p');
  paragraph.textContent = 'host page content';
  document.body.appendChild(paragraph);

  element = document.createElement('urban-dmn');
  element.style.width = '1200px';
  element.style.height = '700px';
});

afterEach(() => {
  element.remove();
  paragraph.remove();
  hostile.remove();
  applyTheme(document.createElement('div'), KIE_THEME);
});

async function openEditor() {
  document.body.appendChild(element);
  element.setXml(loanApproval);
  await until(() =>
    element.shadowRoot.textContent.includes('Loan approval'));
  await until(() =>
    element.shadowRoot.adoptedStyleSheets.some(
      (s) => s.cssRules.length > 100));
}

describe('style isolation', () => {
  it('the hostile page styles are active (sanity)', () => {
    const style = getComputedStyle(paragraph);
    expect(style.fontFamily).toBe('serif');
    expect(style.color).toBe('rgb(255, 0, 0)');
  });

  it('the editor is not altered by the host page styles', async () => {
    await openEditor();

    const node = [
      ...element.shadowRoot.querySelectorAll('.react-flow__node')
    ].find((n) => n.textContent.includes('Loan approval'));
    const style = getComputedStyle(node);
    expect(style.fontFamily).not.toBe('serif');
    expect(style.color).not.toBe('rgb(255, 0, 0)');
  });

  it('the editor does not alter the host page', async () => {
    const before = { ...getComputedStyle(paragraph) };
    const headBefore =
      document.head.querySelectorAll('style, link').length;

    await openEditor();

    const after = getComputedStyle(paragraph);
    for (const property of [
      'margin', 'fontFamily', 'fontSize', 'color', 'letterSpacing'
    ]) {
      expect(after[property]).toBe(before[property]);
    }
    // no stylesheet was injected into the document head
    expect(document.head.querySelectorAll('style, link').length)
      .toBe(headBefore);
  });

  it('floating panels portaled to document.body stay styled', async () => {
    await openEditor();

    const overlaysButton = [
      ...element.shadowRoot.querySelectorAll('button')
    ].find((b) =>
      (b.getAttribute('title') ?? '').toLowerCase().includes('overlays'));
    expect(overlaysButton).toBeDefined();
    overlaysButton.click();

    // the popover lands OUTSIDE the shadow root, in document.body…
    const popover = await until(() =>
      document.body.querySelector('.pf-v5-c-popover'));
    expect(element.shadowRoot.contains(popover)).toBe(false);

    // …but the document-level portal sheet styles it
    const content = popover.querySelector('.pf-v5-c-popover__content');
    const style = getComputedStyle(content);
    expect(style.backgroundColor).toBe('rgb(255, 255, 255)');
    expect(style.fontFamily).toContain('RedHatText');

    // and it is positioned over the viewport, not at 0,0
    const box = popover.getBoundingClientRect();
    expect(box.width).toBeGreaterThan(50);
    expect(box.height).toBeGreaterThan(50);

    // the host paragraph is still untouched by the portal sheet
    expect(getComputedStyle(paragraph).color).toBe('rgb(255, 0, 0)');
  });
});

describe('theming by CSS variables', () => {
  it('switches between the KIE and Ossie themes without reloading', async () => {
    await openEditor();
    const container =
      element.shadowRoot.querySelector('.urban-dmn-container');

    // stock KIE look
    expect(getComputedStyle(container).backgroundColor)
      .toBe('rgb(255, 255, 255)');

    // Ossie theme: background, text and font change live
    applyTheme(element, OSSIE_THEME);
    expect(getComputedStyle(container).backgroundColor)
      .toBe('rgb(238, 243, 244)');
    expect(getComputedStyle(container).color)
      .toBe('rgb(19, 35, 46)');
    expect(getComputedStyle(container).fontFamily)
      .toContain('IBM Plex Sans');

    // the model is still open (no reload happened)
    expect(element.shadowRoot.textContent).toContain('Loan approval');
    expect(element.getXml()).toContain('decisionTable');

    // and back
    applyTheme(element, KIE_THEME);
    expect(getComputedStyle(container).backgroundColor)
      .toBe('rgb(255, 255, 255)');
  });

  it('themes the portaled floating panels too', async () => {
    await openEditor();
    applyTheme(element, OSSIE_THEME);

    const overlaysButton = [
      ...element.shadowRoot.querySelectorAll('button')
    ].find((b) =>
      (b.getAttribute('title') ?? '').toLowerCase().includes('overlays'));
    overlaysButton.click();
    const popover = await until(() =>
      document.body.querySelector('.pf-v5-c-popover'));

    const content = popover.querySelector('.pf-v5-c-popover__content');
    expect(getComputedStyle(content).fontFamily)
      .toContain('IBM Plex Sans');
  });
});
