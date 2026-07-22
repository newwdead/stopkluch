/**
 * Content script (этапы C–D):
 * перехват отправки ChatGPT + локальные настройки/счётчик.
 */
(function () {
  'use strict';

  var MARKER_ATTR = 'data-stopkluch';
  var MARKER_VALUE = 'active';

  // Окно разрешения на осознанную отправку (нужен реальный Enter/клик пользователя).
  var allowSendUntil = 0;
  var allowEventBudget = 0;
  var handling = false;
  var cachedSettings = {
    enabled: true,
    siteChatgpt: true,
    siteClaude: true,
    siteGigachat: true,
    siteDeepseek: true,
    blockedCount: 0
  };

  function resolveSiteId() {
    var host = (location.hostname || '').toLowerCase();
    if (host === 'chatgpt.com' || host.endsWith('.chatgpt.com') || host === 'chat.openai.com') {
      return 'chatgpt';
    }
    if (host === 'claude.ai' || host.endsWith('.claude.ai')) {
      return 'claude';
    }
    if (
      host === 'giga.chat' ||
      host.endsWith('.giga.chat') ||
      host === 'gigachat.sber.ru' ||
      host.endsWith('.gigachat.sber.ru')
    ) {
      return 'gigachat';
    }
    if (host === 'chat.deepseek.com' || host.endsWith('.deepseek.com')) {
      return 'deepseek';
    }
    return null;
  }

  function getAdapter() {
    if (typeof StopKluchAdapters === 'undefined') {
      return null;
    }
    var siteId = resolveSiteId();
    if (!siteId) {
      return null;
    }
    return StopKluchAdapters[siteId] || null;
  }

  function detectorReady() {
    return (
      typeof StopKluchDetector !== 'undefined' &&
      typeof StopKluchDetector.scanText === 'function'
    );
  }

  function settingsReady() {
    return typeof StopKluchSettings !== 'undefined';
  }

  function isProtectionEnabled() {
    if (!settingsReady()) {
      return true;
    }
    var siteId = resolveSiteId();
    if (!siteId) {
      return false;
    }
    if (typeof StopKluchSettings.isProtectionActiveForSite === 'function') {
      return StopKluchSettings.isProtectionActiveForSite(cachedSettings, siteId);
    }
    return StopKluchSettings.isProtectionActiveForChatgpt(cachedSettings);
  }

  function refreshSettings(callback) {
    if (!settingsReady()) {
      if (typeof callback === 'function') {
        callback(cachedSettings);
      }
      return;
    }

    StopKluchSettings.getSettings(function (err, settings) {
      if (!err && settings) {
        cachedSettings = settings;
      }
      if (typeof callback === 'function') {
        callback(cachedSettings);
      }
    });
  }

  function isSendAllowed() {
    return allowEventBudget > 0 && Date.now() < allowSendUntil;
  }

  function allowSendOnce() {
    // Несколько событий на один жест (keydown + beforeinput + click).
    allowEventBudget = 8;
    allowSendUntil = Date.now() + 15000;
  }

  function consumeSendAllowance() {
    if (allowEventBudget > 0) {
      allowEventBudget -= 1;
    }
    if (allowEventBudget <= 0) {
      allowSendUntil = 0;
      if (StopKluchOverlay && typeof StopKluchOverlay.hideHint === 'function') {
        StopKluchOverlay.hideHint();
      }
    }
  }

  function clearSendAllowance() {
    allowEventBudget = 0;
    allowSendUntil = 0;
  }

  function getBlockingMatches(text) {
    if (!detectorReady()) {
      return [];
    }

    var matches = StopKluchDetector.scanText(text) || [];
    return matches.filter(function (match) {
      return match.recommendedAction === 'block';
    });
  }

  function applyMasks(text, matches) {
    var sorted = matches.slice().sort(function (a, b) {
      return b.start - a.start;
    });

    var result = text;
    for (var i = 0; i < sorted.length; i += 1) {
      var match = sorted[i];
      if (
        typeof match.start !== 'number' ||
        typeof match.end !== 'number' ||
        match.start < 0 ||
        match.end > result.length ||
        match.start >= match.end
      ) {
        continue;
      }
      var replacement =
        typeof match.maskedValue === 'string' ? match.maskedValue : '***';
      result = result.slice(0, match.start) + replacement + result.slice(match.end);
    }
    return result;
  }

  function markPage() {
    if (document.documentElement) {
      document.documentElement.setAttribute(MARKER_ATTR, MARKER_VALUE);
    }
  }

  function stopEvent(event) {
    event.preventDefault();
    event.stopPropagation();
    if (typeof event.stopImmediatePropagation === 'function') {
      event.stopImmediatePropagation();
    }
  }

  function diagnose(eventType, details) {
    // Без текста пользователя и без секретов — только служебная диагностика.
    console.info('[СтопКлюч]', eventType, details);
  }

  function recordBlockedAttempt() {
    if (!settingsReady()) {
      return;
    }
    StopKluchSettings.incrementBlockedCount(function (err, count) {
      if (err) {
        diagnose('не удалось обновить счётчик', {});
        return;
      }
      cachedSettings.blockedCount = count;
      diagnose('счётчик остановленных отправок', { blockedCount: count });
    });
  }

  function showMatches(matches, adapter, options) {
    if (!StopKluchOverlay || typeof StopKluchOverlay.showWarning !== 'function') {
      diagnose('overlay недоступен', { matches: matches.length });
      return;
    }

    var opts = options || {};
    if (opts.recordStat) {
      recordBlockedAttempt();
    }

    StopKluchOverlay.showWarning({
      matches: matches,
      onMask: function () {
        var editor = adapter.findEditor();
        if (!editor) {
          StopKluchOverlay.close();
          return;
        }

        var current = adapter.getText(editor);
        var normalized =
          typeof StopKluchDetector.normalizeText === 'function'
            ? StopKluchDetector.normalizeText(current)
            : current;
        var blocking = getBlockingMatches(normalized);
        var maskedText = applyMasks(normalized, blocking);
        adapter.setText(editor, maskedText);

        var again = getBlockingMatches(adapter.getText(editor));
        if (again.length === 0) {
          StopKluchOverlay.close();
          return;
        }

        showMatches(again, adapter, { recordStat: false });
      },
      onCancel: function () {
        clearSendAllowance();
        StopKluchOverlay.close();
      },
      onSendAnyway: function () {
        // ChatGPT игнорирует программный click/Enter (isTrusted=false).
        // Разрешаем следующую РЕАЛЬНУЮ отправку пользователя.
        StopKluchOverlay.close();
        allowSendOnce();
        if (typeof StopKluchOverlay.showHint === 'function') {
          StopKluchOverlay.showHint(
            'Разрешено отправить с секретом. Нажмите Enter или кнопку отправки ChatGPT ещё раз.',
            15000
          );
        }
        var editor = adapter.findEditor();
        if (editor && typeof editor.focus === 'function') {
          editor.focus();
        }
        diagnose('ожидание подтверждения отправки пользователем', {});
      }
    });
  }

  function guardSend(adapter, event, source) {
    if (!isProtectionEnabled()) {
      diagnose('защита выключена настройками', { source: source });
      return false;
    }

    if (isSendAllowed()) {
      consumeSendAllowance();
      diagnose('пропуск (разрешено пользователем)', { source: source });
      return false;
    }

    if (handling) {
      stopEvent(event);
      return true;
    }

    if (StopKluchOverlay && StopKluchOverlay.isOpen && StopKluchOverlay.isOpen()) {
      // Клики по нашему окну не считаем отправкой ChatGPT.
      if (
        event &&
        event.target &&
        event.target.closest &&
        event.target.closest('#stopkluch-overlay-root')
      ) {
        return false;
      }
      stopEvent(event);
      return true;
    }

    var editor = adapter.findEditor();
    if (!editor) {
      diagnose('редактор не найден', { source: source });
      return false;
    }

    var text = adapter.getText(editor);
    var blocking = getBlockingMatches(text);

    diagnose('проверка перед отправкой', {
      source: source,
      textLength: text.length,
      blockCount: blocking.length
    });

    if (blocking.length === 0) {
      return false;
    }

    handling = true;
    try {
      stopEvent(event);
      showMatches(blocking, adapter, { recordStat: true });
    } finally {
      handling = false;
    }
    return true;
  }

  function isEnterSend(event) {
    if (event.key !== 'Enter' && event.keyCode !== 13) {
      return false;
    }
    if (event.shiftKey || event.isComposing) {
      return false;
    }
    return true;
  }

  function onKeyDown(event) {
    var adapter = getAdapter();
    if (!adapter || !isEnterSend(event)) {
      return;
    }

    var siteId = resolveSiteId();
    var editor = adapter.findEditor();
    var fromEditor = adapter.isEventFromEditor(event, editor);
    var textLen = adapter.getText(editor).length;

    if (siteId === 'deepseek') {
      diagnose('deepseek keydown', {
        target: event.target ? event.target.tagName : 'none',
        fromEditor: fromEditor,
        hasEditor: !!editor,
        textLength: textLen
      });
      // На DeepSeek Enter почти всегда = отправка: проверяем всегда,
      // если есть поле/текст (иначе пропускаем пустой Enter).
      if (!fromEditor && textLen === 0 && !(event.target && event.target.tagName === 'TEXTAREA')) {
        return;
      }
      guardSend(adapter, event, 'keydown');
      return;
    }

    if (!fromEditor) {
      return;
    }

    guardSend(adapter, event, 'keydown');
  }

  function onBeforeInput(event) {
    var adapter = getAdapter();
    if (!adapter) {
      return;
    }

    // Enter в contenteditable часто приходит как insertParagraph.
    var inputType = event.inputType || '';
    if (inputType !== 'insertParagraph' && inputType !== 'insertLineBreak') {
      return;
    }
    if (event.shiftKey) {
      return;
    }

    if (inputType === 'insertLineBreak' && resolveSiteId() !== 'deepseek') {
      return;
    }

    if (
      !adapter.isEventFromEditor(event, adapter.findEditor()) &&
      resolveSiteId() !== 'deepseek'
    ) {
      return;
    }

    guardSend(adapter, event, 'beforeinput');
  }

  function onPointerOrClick(event) {
    var adapter = getAdapter();
    if (!adapter) {
      return;
    }

    var target = event.target;
    if (
      target &&
      target.closest &&
      (target.closest('#stopkluch-overlay-root') || target.closest('#stopkluch-hint'))
    ) {
      return;
    }

    var isSend =
      adapter.isSendButton(target) ||
      (adapter.isSendControl && adapter.isSendControl(target));

    // DeepSeek: клик в нижней зоне рядом с композером при наличии секрета.
    if (!isSend && resolveSiteId() === 'deepseek') {
      var editor = adapter.findEditor();
      var text = adapter.getText(editor);
      var blocking = getBlockingMatches(text);
      if (
        blocking.length > 0 &&
        typeof event.clientY === 'number' &&
        event.clientY > window.innerHeight * 0.65
      ) {
        diagnose('deepseek bottom-click candidate', {
          textLength: text.length,
          blockCount: blocking.length,
          target: target ? target.tagName : 'none'
        });
        isSend = true;
      }
    }

    if (!isSend) {
      return;
    }

    guardSend(adapter, event, event.type);
  }

  function onSubmit(event) {
    var adapter = getAdapter();
    if (!adapter) {
      return;
    }

    var editor = adapter.findEditor();
    if (!editor) {
      return;
    }

    var form = event.target;
    if (!form || (form !== editor && !(form.contains && form.contains(editor)))) {
      return;
    }

    guardSend(adapter, event, 'submit');
  }

  function bindDeepseekTextareas() {
    if (resolveSiteId() !== 'deepseek') {
      return;
    }

    var areas = document.querySelectorAll('textarea');
    for (var i = 0; i < areas.length; i += 1) {
      var area = areas[i];
      if (area.getAttribute('data-stopkluch-bound') === '1') {
        continue;
      }
      area.setAttribute('data-stopkluch-bound', '1');
      area.addEventListener(
        'keydown',
        function (event) {
          if (!isEnterSend(event)) {
            return;
          }
          var adapter = getAdapter();
          if (!adapter) {
            return;
          }
          diagnose('deepseek textarea-bound keydown', {
            textLength: adapter.getText(event.target).length
          });
          guardSend(adapter, event, 'textarea-bound');
        },
        true
      );
    }
  }

  function watchDeepseekDom() {
    if (resolveSiteId() !== 'deepseek') {
      return;
    }

    bindDeepseekTextareas();

    if (!document.documentElement || typeof MutationObserver !== 'function') {
      return;
    }

    var observer = new MutationObserver(function () {
      bindDeepseekTextareas();
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true
    });

    // Повторная проверка после гидрации React.
    setTimeout(bindDeepseekTextareas, 1000);
    setTimeout(bindDeepseekTextareas, 3000);
  }

  function bootstrap() {
    markPage();

    refreshSettings(function (settings) {
      var detectorOk = detectorReady();
      var adapterOk = !!getAdapter();
      var editorNow = adapterOk ? getAdapter().findEditor() : null;
      var protectionOn = isProtectionEnabled();

      console.info(
        '[СтопКлюч] защита активна (v0.2.1). site:',
        resolveSiteId() || 'unknown',
        '| frame:',
        window === window.top ? 'top' : 'iframe',
        '| detector:',
        detectorOk ? 'готов' : 'не найден',
        '| adapter:',
        adapterOk ? 'готов' : 'не найден',
        '| utils:',
        typeof StopKluchAdapterUtils !== 'undefined' && StopKluchAdapterUtils.VERSION
          ? StopKluchAdapterUtils.VERSION
          : 'нет',
        '| editor:',
        editorNow ? 'найден' : 'пока нет',
        '| protection:',
        protectionOn ? 'вкл' : 'выкл',
        '| blockedCount:',
        settings.blockedCount
      );
    });

    if (settingsReady()) {
      StopKluchSettings.onChanged(function (settings) {
        cachedSettings = settings;
        diagnose('настройки обновлены', {
          enabled: settings.enabled,
          siteChatgpt: settings.siteChatgpt,
          siteClaude: settings.siteClaude,
          siteGigachat: settings.siteGigachat,
          siteDeepseek: settings.siteDeepseek,
          blockedCount: settings.blockedCount
        });
      });
    }

    // Только window: иначе один click обрабатывается дважды (window + document)
    // и «Отправить как есть» снова блокируется.
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('beforeinput', onBeforeInput, true);
    window.addEventListener('pointerdown', onPointerOrClick, true);
    window.addEventListener('click', onPointerOrClick, true);
    window.addEventListener('submit', onSubmit, true);

    watchDeepseekDom();
  }

  if (document.documentElement) {
    bootstrap();
  } else {
    document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
  }
})();
