/**
 * Адаптер сайта ChatGPT (chatgpt.com / chat.openai.com).
 * Инкапсулирует селекторы DOM и работу с редактором ProseMirror/Lexical.
 */
(function (global) {
  'use strict';

  var EDITOR_SELECTORS = [
    '#prompt-textarea',
    '[data-testid="prompt-textarea"]',
    'div[contenteditable="true"]#prompt-textarea',
    'div.ProseMirror[contenteditable="true"]',
    'div[contenteditable="true"][data-id="root"]',
    'div[contenteditable="true"][role="textbox"]',
    '[contenteditable="true"].ProseMirror'
  ];

  var SEND_SELECTORS = [
    'button[data-testid="send-button"]',
    'button[data-testid="composer-send-button"]',
    'button[aria-label="Send prompt"]',
    'button[aria-label*="Send"]',
    'button[aria-label*="Отправить"]',
    'button[aria-label*="отправ"]',
    '[data-testid="send-button"]',
    'form button[type="submit"]'
  ];

  function queryFirst(selectors, root) {
    var scope = root || document;
    for (var i = 0; i < selectors.length; i += 1) {
      var el = scope.querySelector(selectors[i]);
      if (el && isVisible(el)) {
        return el;
      }
    }
    for (var j = 0; j < selectors.length; j += 1) {
      var fallback = scope.querySelector(selectors[j]);
      if (fallback) {
        return fallback;
      }
    }
    return null;
  }

  function isVisible(el) {
    if (!el || !el.getBoundingClientRect) {
      return false;
    }
    var rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function findComposerForm() {
    var editor = queryFirst(EDITOR_SELECTORS);
    if (editor && editor.closest) {
      var form = editor.closest('form');
      if (form) {
        return form;
      }
    }
    return document.querySelector('form[data-type="unified-composer"]') ||
      document.querySelector('form.stretch') ||
      null;
  }

  function findEditor() {
    var active = document.activeElement;
    if (active && isEditable(active)) {
      var composerEditable = closestEditable(active);
      if (composerEditable && isInComposerArea(composerEditable)) {
        return composerEditable;
      }
    }

    var bySelector = queryFirst(EDITOR_SELECTORS);
    if (bySelector) {
      return closestEditable(bySelector) || bySelector;
    }

    var form = findComposerForm();
    if (form) {
      var nested = form.querySelector('[contenteditable="true"], textarea');
      if (nested) {
        return nested;
      }
    }

    return null;
  }

  function isEditable(el) {
    if (!el || el.nodeType !== 1) {
      return false;
    }
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      return true;
    }
    var ce = el.getAttribute && el.getAttribute('contenteditable');
    return ce === 'true' || ce === '';
  }

  function closestEditable(el) {
    var node = el;
    while (node && node.nodeType === 1) {
      if (isEditable(node)) {
        return node;
      }
      node = node.parentElement;
    }
    return null;
  }

  function isInComposerArea(el) {
    if (!el) {
      return false;
    }
    if (el.id === 'prompt-textarea' || (el.closest && el.closest('#prompt-textarea'))) {
      return true;
    }
    if (el.closest && el.closest('form')) {
      var form = el.closest('form');
      if (form.querySelector('#prompt-textarea, [data-testid="prompt-textarea"], [data-testid="send-button"]')) {
        return true;
      }
    }
    return false;
  }

  function findSendButton() {
    var form = findComposerForm();
    if (form) {
      var inForm = queryFirst(SEND_SELECTORS, form);
      if (inForm) {
        return inForm;
      }
    }
    return queryFirst(SEND_SELECTORS);
  }

  function getText(editor) {
    if (!editor) {
      return '';
    }

    if (typeof editor.value === 'string' && (editor.tagName === 'TEXTAREA' || editor.tagName === 'INPUT')) {
      return editor.value;
    }

    var text = editor.innerText || editor.textContent || '';
    return String(text).replace(/\u00a0/g, ' ').replace(/\u200B/g, '').trim();
  }

  /**
   * Записывает текст в редактор с учётом внутреннего состояния ProseMirror/Lexical.
   * @param {Element} editor
   * @param {string} text
   * @returns {boolean}
   */
  function setText(editor, text) {
    if (!editor) {
      return false;
    }

    var nextText = typeof text === 'string' ? text : '';

    if (editor.tagName === 'TEXTAREA' || editor.tagName === 'INPUT') {
      editor.focus();
      editor.value = nextText;
      editor.dispatchEvent(new Event('input', { bubbles: true }));
      editor.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }

    editor.focus();

    try {
      var selection = window.getSelection();
      var range = document.createRange();
      range.selectNodeContents(editor);
      selection.removeAllRanges();
      selection.addRange(range);
    } catch (err) {
      // Продолжаем через execCommand / fallback.
    }

    var inserted = false;
    try {
      inserted = document.execCommand('selectAll', false, null);
      inserted = document.execCommand('insertText', false, nextText) || inserted;
    } catch (err2) {
      inserted = false;
    }

    if (!inserted || getText(editor) !== nextText.trim()) {
      while (editor.firstChild) {
        editor.removeChild(editor.firstChild);
      }
      var paragraph = document.createElement('p');
      if (nextText) {
        paragraph.textContent = nextText;
      } else {
        paragraph.appendChild(document.createElement('br'));
      }
      editor.appendChild(paragraph);
      editor.dispatchEvent(
        new InputEvent('input', {
          bubbles: true,
          cancelable: true,
          inputType: 'insertText',
          data: nextText
        })
      );
    }

    return true;
  }

  function isEventFromEditor(event, editor) {
    if (!event || !event.target) {
      return false;
    }
    if (editor && (editor === event.target || (editor.contains && editor.contains(event.target)))) {
      return true;
    }
    var editable = closestEditable(event.target);
    return !!(editable && isInComposerArea(editable));
  }

  function isStopKluchUi(element) {
    if (!element || !element.closest) {
      return false;
    }
    return !!(
      element.closest('#stopkluch-overlay-root') ||
      element.closest('#stopkluch-hint')
    );
  }

  function isSendControl(element) {
    if (!element || element.nodeType !== 1) {
      return false;
    }

    // Кнопки нашего overlay нельзя считать кнопкой отправки ChatGPT.
    if (isStopKluchUi(element)) {
      return false;
    }

    var node = element;
    if (element.closest) {
      var closestControl = element.closest('button, [role="button"], a');
      if (closestControl) {
        node = closestControl;
      }
    }

    if (isStopKluchUi(node)) {
      return false;
    }

    if (node.matches) {
      for (var i = 0; i < SEND_SELECTORS.length; i += 1) {
        try {
          if (node.matches(SEND_SELECTORS[i])) {
            return true;
          }
        } catch (err) {
          // Некорректный селектор — пропускаем.
        }
      }
    }

    var testId = (node.getAttribute && node.getAttribute('data-testid')) || '';
    var aria = ((node.getAttribute && node.getAttribute('aria-label')) || '').toLowerCase();

    if (testId === 'send-button' || testId === 'composer-send-button') {
      return true;
    }
    // Только aria-label ChatGPT, не textContent наших кнопок.
    if (aria.indexOf('send prompt') !== -1 || aria.indexOf('отправить') !== -1) {
      return true;
    }
    // Кнопка отправки в композере часто рядом с редактором и без текста.
    if (node.tagName === 'BUTTON' && isInComposerArea(node)) {
      var disabled = node.disabled || node.getAttribute('aria-disabled') === 'true';
      var isStop = testId.indexOf('stop') !== -1 || aria.indexOf('stop') !== -1;
      if (!disabled && !isStop && findSendButton() === node) {
        return true;
      }
    }

    return false;
  }

  global.StopKluchAdapters = global.StopKluchAdapters || {};
  global.StopKluchAdapters.chatgpt = {
    id: 'chatgpt',
    findEditor: findEditor,
    findSendButton: findSendButton,
    getText: getText,
    setText: setText,
    isEventFromEditor: isEventFromEditor,
    isSendButton: isSendControl,
    isSendControl: isSendControl,
    isInComposerArea: isInComposerArea
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
