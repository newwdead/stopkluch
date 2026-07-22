/**
 * Общие утилиты DOM-адаптеров сайтов.
 * Версия: 0.1.1 — без рекурсии findEditor/isComposerArea.
 */
(function (global) {
  'use strict';

  var UTILS_VERSION = '0.2.0';

  function isVisible(el) {
    if (!el || !el.getBoundingClientRect) {
      return false;
    }
    var rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function queryFirst(selectors, root) {
    var scope = root || document;
    var i;
    for (i = 0; i < selectors.length; i += 1) {
      var el = scope.querySelector(selectors[i]);
      if (el && isVisible(el)) {
        return el;
      }
    }
    for (i = 0; i < selectors.length; i += 1) {
      var fallback = scope.querySelector(selectors[i]);
      if (fallback) {
        return fallback;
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
    return ce === 'true' || ce === '' || ce === 'plaintext-only';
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

  function isStopKluchUi(element) {
    if (!element || !element.closest) {
      return false;
    }
    return !!(
      element.closest('#stopkluch-overlay-root') ||
      element.closest('#stopkluch-hint')
    );
  }

  function getText(editor) {
    if (!editor) {
      return '';
    }
    if (
      typeof editor.value === 'string' &&
      (editor.tagName === 'TEXTAREA' || editor.tagName === 'INPUT')
    ) {
      return editor.value;
    }
    var text = editor.innerText || editor.textContent || '';
    return String(text).replace(/\u00a0/g, ' ').replace(/\u200B/g, '').trim();
  }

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
      // ignore
    }

    var inserted = false;
    try {
      document.execCommand('selectAll', false, null);
      inserted = document.execCommand('insertText', false, nextText);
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

  /**
   * Создаёт адаптер сайта.
   * Важно: isComposerArea никогда не вызывает findEditor.
   */
  function createAdapter(config) {
    var editorSelectors = config.editorSelectors || [];
    var sendSelectors = config.sendSelectors || [];

    function elementMatchesAny(el, selectors) {
      if (!el) {
        return false;
      }
      for (var i = 0; i < selectors.length; i += 1) {
        try {
          if (el.matches && el.matches(selectors[i])) {
            return true;
          }
          if (el.closest && el.closest(selectors[i])) {
            return true;
          }
        } catch (err) {
          // ignore invalid selector
        }
      }
      return false;
    }

    function isComposerArea(el) {
      if (!el || isStopKluchUi(el)) {
        return false;
      }
      return elementMatchesAny(el, editorSelectors);
    }

    function findEditor() {
      // 1) Сначала селекторы — без проверки activeElement/isComposerArea.
      var bySelector = queryFirst(editorSelectors);
      if (bySelector) {
        return closestEditable(bySelector) || bySelector;
      }

      // 2) Фокус: только если элемент сам похож на редактор по селекторам.
      var active = document.activeElement;
      if (active && isEditable(active)) {
        var focused = closestEditable(active);
        if (focused && elementMatchesAny(focused, editorSelectors)) {
          return focused;
        }
      }

      return null;
    }

    function findSendButton() {
      var editor = findEditor();
      if (editor && editor.closest) {
        var form = editor.closest('form');
        if (form) {
          var inForm = queryFirst(sendSelectors, form);
          if (inForm) {
            return inForm;
          }
        }
      }
      return queryFirst(sendSelectors);
    }

    function isEventFromEditor(event, editor) {
      if (!event || !event.target) {
        return false;
      }
      if (
        editor &&
        (editor === event.target ||
          (editor.contains && editor.contains(event.target)))
      ) {
        return true;
      }
      var editable = closestEditable(event.target);
      return !!(editable && isComposerArea(editable));
    }

    function isSendControl(element) {
      if (!element || element.nodeType !== 1 || isStopKluchUi(element)) {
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
        for (var i = 0; i < sendSelectors.length; i += 1) {
          try {
            if (node.matches(sendSelectors[i])) {
              return true;
            }
          } catch (err) {
            // ignore
          }
        }
      }

      var testId = (node.getAttribute && node.getAttribute('data-testid')) || '';
      var aria = (
        (node.getAttribute && node.getAttribute('aria-label')) ||
        ''
      ).toLowerCase();

      if (testId === 'send-button' || testId === 'composer-send-button') {
        return true;
      }
      if (
        aria.indexOf('send message') !== -1 ||
        aria.indexOf('send prompt') !== -1 ||
        aria.indexOf('отправить') !== -1
      ) {
        return true;
      }

      return false;
    }

    return {
      id: config.id,
      findEditor: findEditor,
      findSendButton: findSendButton,
      getText: getText,
      setText: setText,
      isEventFromEditor: isEventFromEditor,
      isSendButton: isSendControl,
      isSendControl: isSendControl,
      isInComposerArea: isComposerArea
    };
  }

  global.StopKluchAdapterUtils = {
    VERSION: UTILS_VERSION,
    queryFirst: queryFirst,
    isVisible: isVisible,
    isEditable: isEditable,
    closestEditable: closestEditable,
    isStopKluchUi: isStopKluchUi,
    getText: getText,
    setText: setText,
    createAdapter: createAdapter
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
