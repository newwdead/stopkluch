/**
 * Адаптер DeepSeek (chat.deepseek.com) — v0.2.0.
 *
 * Особенности UI:
 * - основной ввод: #chat-input или textarea[name=search];
 * - кнопка отправки часто div.ds-icon-button без aria-label Send;
 * - при document_start редактора ещё нет — ищем в момент отправки.
 */
(function (global) {
  'use strict';

  var utils = global.StopKluchAdapterUtils;
  if (!utils) {
    return;
  }

  var EDITOR_SELECTORS = [
    '#chat-input',
    'textarea#chat-input',
    'textarea[name="search"]',
    'textarea[placeholder="Message DeepSeek"]',
    'textarea[placeholder*="Message DeepSeek"]',
    'textarea[placeholder*="Send a message"]',
    'textarea[placeholder*="DeepSeek"]',
    'textarea[placeholder*="message" i]',
    'textarea[placeholder*="Message"]',
    'textarea[placeholder*="сообщение" i]',
    'textarea[data-testid="chat-input"]'
  ];

  function isChatTextarea(el) {
    if (!el || el.tagName !== 'TEXTAREA') {
      return false;
    }
    if (utils.isStopKluchUi(el)) {
      return false;
    }
    if (el.id === 'chat-input' || el.name === 'search') {
      return true;
    }
    var ph = String(el.getAttribute('placeholder') || '').toLowerCase();
    if (
      ph.indexOf('deepseek') !== -1 ||
      ph.indexOf('message') !== -1 ||
      ph.indexOf('сообщ') !== -1 ||
      ph.indexOf('ask') !== -1
    ) {
      return true;
    }
    // Большое поле ввода внизу экрана.
    var rect = el.getBoundingClientRect();
    return rect.width > 200 && rect.top > window.innerHeight * 0.45;
  }

  function queryInShadows(selector, root) {
    var scope = root || document;
    try {
      var direct = scope.querySelector(selector);
      if (direct) {
        return direct;
      }
    } catch (err) {
      return null;
    }

    var all = scope.querySelectorAll('*');
    for (var i = 0; i < all.length; i += 1) {
      var node = all[i];
      if (node.shadowRoot) {
        var nested = queryInShadows(selector, node.shadowRoot);
        if (nested) {
          return nested;
        }
      }
    }
    return null;
  }

  function findEditor() {
    // 1) То, что сейчас в фокусе — самый надёжный вариант.
    var active = document.activeElement;
    if (active && active.shadowRoot && active.shadowRoot.activeElement) {
      active = active.shadowRoot.activeElement;
    }
    if (active && active.tagName === 'TEXTAREA' && isChatTextarea(active)) {
      return active;
    }
    if (active && utils.isEditable(active) && !utils.isStopKluchUi(active)) {
      var focused = utils.closestEditable(active);
      if (focused && focused.tagName === 'TEXTAREA' && isChatTextarea(focused)) {
        return focused;
      }
    }

    // 2) Известные селекторы (включая shadow DOM).
    for (var i = 0; i < EDITOR_SELECTORS.length; i += 1) {
      try {
        var el =
          document.querySelector(EDITOR_SELECTORS[i]) ||
          queryInShadows(EDITOR_SELECTORS[i], document);
        if (el && isChatTextarea(el)) {
          return el;
        }
        if (el && el.tagName === 'TEXTAREA') {
          return el;
        }
      } catch (err) {
        // ignore
      }
    }

    // 3) Любой подходящий textarea: сначала с текстом, потом нижний.
    var areas = document.querySelectorAll('textarea');
    var withText = null;
    var bottomMost = null;
    var bestTop = -1;
    for (var a = 0; a < areas.length; a += 1) {
      var area = areas[a];
      if (!isChatTextarea(area)) {
        continue;
      }
      var value = utils.getText(area);
      if (value && !withText) {
        withText = area;
      }
      var top = area.getBoundingClientRect().top;
      if (top > bestTop) {
        bestTop = top;
        bottomMost = area;
      }
    }
    return withText || bottomMost;
  }

  function getText(editor) {
    var primary = editor || findEditor();
    var primaryText = utils.getText(primary);
    if (primaryText) {
      return primaryText;
    }

    // Запасной путь: самый длинный текст среди chat-textarea.
    var areas = document.querySelectorAll('textarea');
    var best = '';
    for (var i = 0; i < areas.length; i += 1) {
      if (!isChatTextarea(areas[i])) {
        continue;
      }
      var text = utils.getText(areas[i]);
      if (text.length > best.length) {
        best = text;
      }
    }
    return best;
  }

  function findComposerRoot(editor) {
    var current = editor || findEditor();
    if (!current || !current.closest) {
      return null;
    }
    return (
      current.closest('form') ||
      current.closest('[class*="chat-input"]') ||
      current.closest('[class*="ChatInput"]') ||
      current.closest('[class*="input-area"]') ||
      current.closest('[class*="composer"]') ||
      current.parentElement ||
      null
    );
  }

  function findSendButton() {
    var editor = findEditor();
    var root = findComposerRoot(editor);
    var scope = root || document;

    var preferred = [
      'button[data-testid="send-button"]',
      'button[aria-label*="Send" i]',
      'button[aria-label*="Отправить"]',
      'div.ds-icon-button[role="button"]',
      'div[role="button"].ds-icon-button',
      '.ds-icon-button',
      'button.ds-button--circle',
      'div[role="button"].ds-button',
      'button.ds-button'
    ];

    for (var i = 0; i < preferred.length; i += 1) {
      try {
        var nodes = scope.querySelectorAll(preferred[i]);
        for (var n = nodes.length - 1; n >= 0; n -= 1) {
          var node = nodes[n];
          if (!node) {
            continue;
          }
          if (utils.isVisible(node) || node.getClientRects().length > 0) {
            return node;
          }
        }
      } catch (err) {
        // ignore
      }
    }

    return null;
  }

  function isInComposerArea(el) {
    if (!el) {
      return false;
    }
    var editor = findEditor();
    if (!editor) {
      return false;
    }
    if (editor === el || (editor.contains && editor.contains(el))) {
      return true;
    }
    var root = findComposerRoot(editor);
    return !!(root && root.contains && root.contains(el));
  }

  function isEventFromEditor(event, editor) {
    if (!event || !event.target) {
      return false;
    }

    // На DeepSeek достаточно любого chat textarea.
    var area = event.target.closest
      ? event.target.closest('textarea')
      : null;
    if (area && isChatTextarea(area)) {
      return true;
    }

    var current = editor || findEditor();
    if (
      current &&
      (current === event.target ||
        (current.contains && current.contains(event.target)))
    ) {
      return true;
    }

    var editable = utils.closestEditable(event.target);
    return !!(editable && isInComposerArea(editable));
  }

  function isSendControl(element) {
    if (!element || element.nodeType !== 1 || utils.isStopKluchUi(element)) {
      return false;
    }

    var node = element.closest
      ? element.closest(
          'button, [role="button"], div.ds-icon-button, .ds-icon-button, .ds-button'
        )
      : element;

    if (!node || utils.isStopKluchUi(node)) {
      return false;
    }

    var className = String(node.className || '');
    var aria = ((node.getAttribute && node.getAttribute('aria-label')) || '').toLowerCase();
    var testId = (node.getAttribute && node.getAttribute('data-testid')) || '';

    if (testId === 'send-button') {
      return true;
    }
    if (aria.indexOf('send') !== -1 || aria.indexOf('отправ') !== -1) {
      return true;
    }

    if (
      className.indexOf('ds-icon-button') !== -1 ||
      className.indexOf('ds-button') !== -1
    ) {
      return isInComposerArea(node);
    }

    // Клик по SVG внутри кнопки отправки.
    if (isInComposerArea(node) && (node.tagName === 'BUTTON' || node.getAttribute('role') === 'button')) {
      var send = findSendButton();
      return !!(send && (send === node || send.contains(node) || node.contains(send)));
    }

    return false;
  }

  global.StopKluchAdapters = global.StopKluchAdapters || {};
  global.StopKluchAdapters.deepseek = {
    id: 'deepseek',
    findEditor: findEditor,
    findSendButton: findSendButton,
    getText: getText,
    setText: utils.setText,
    isEventFromEditor: isEventFromEditor,
    isSendButton: isSendControl,
    isSendControl: isSendControl,
    isInComposerArea: isInComposerArea
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
