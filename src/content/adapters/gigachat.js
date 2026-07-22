/**
 * Адаптер GigaChat (giga.chat / gigachat.sber*).
 */
(function (global) {
  'use strict';

  if (!global.StopKluchAdapterUtils || !global.StopKluchAdapterUtils.createAdapter) {
    return;
  }

  var adapter = global.StopKluchAdapterUtils.createAdapter({
    id: 'gigachat',
    editorSelectors: [
      'textarea[placeholder*="сообщение"]',
      'textarea[placeholder*="Сообщение"]',
      'textarea[placeholder*="Спросите"]',
      'textarea[aria-label*="сообщение"]',
      'textarea[aria-label*="Сообщение"]',
      'div[contenteditable="true"][role="textbox"]',
      'div.ProseMirror[contenteditable="true"]',
      'textarea',
      'div[contenteditable="true"]'
    ],
    sendSelectors: [
      'button[aria-label*="Отправить"]',
      'button[aria-label*="отправ"]',
      'button[title*="Отправить"]',
      'button[type="submit"]',
      'button[data-testid*="send"]'
    ]
  });

  global.StopKluchAdapters = global.StopKluchAdapters || {};
  global.StopKluchAdapters.gigachat = adapter;
})(typeof globalThis !== 'undefined' ? globalThis : self);
