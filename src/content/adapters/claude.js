/**
 * Адаптер Claude (claude.ai).
 */
(function (global) {
  'use strict';

  if (!global.StopKluchAdapterUtils || !global.StopKluchAdapterUtils.createAdapter) {
    return;
  }

  var adapter = global.StopKluchAdapterUtils.createAdapter({
    id: 'claude',
    editorSelectors: [
      'div.ProseMirror[contenteditable="true"]',
      'div[contenteditable="true"].ProseMirror',
      '[data-testid="composer-input"]',
      'div[contenteditable="true"][data-testid]',
      '[data-placeholder][contenteditable="true"]',
      'fieldset div.ProseMirror[contenteditable="true"]',
      'div[role="textbox"][contenteditable="true"]',
      'div[contenteditable="plaintext-only"]'
    ],
    sendSelectors: [
      'button[data-testid="send-button"]',
      'button[aria-label="Send message"]',
      'button[aria-label="Send Message"]',
      'button[aria-label*="Send message"]',
      'button[aria-label*="Отправить"]',
      'button[aria-label="Send"]',
      'button[type="submit"]'
    ]
  });

  global.StopKluchAdapters = global.StopKluchAdapters || {};
  global.StopKluchAdapters.claude = adapter;
})(typeof globalThis !== 'undefined' ? globalThis : self);
