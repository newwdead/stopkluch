/**
 * Popup: настройки по сайтам и локальный счётчик.
 */
(function () {
  'use strict';

  var statusEl = document.getElementById('status');
  var enabledToggle = document.getElementById('enabledToggle');
  var blockedCountEl = document.getElementById('blockedCount');
  var resetButton = document.getElementById('resetStats');
  var siteToggles = Array.prototype.slice.call(
    document.querySelectorAll('input[data-site-key]')
  );

  function setStatus(text) {
    if (statusEl) {
      statusEl.textContent = text;
    }
  }

  function countEnabledSites(settings) {
    var n = 0;
    if (settings.siteChatgpt) n += 1;
    if (settings.siteClaude) n += 1;
    if (settings.siteGigachat) n += 1;
    if (settings.siteDeepseek) n += 1;
    return n;
  }

  function render(settings) {
    if (!settings) {
      return;
    }

    if (enabledToggle) {
      enabledToggle.checked = settings.enabled === true;
    }

    siteToggles.forEach(function (toggle) {
      var key = toggle.getAttribute('data-site-key');
      toggle.checked = settings[key] === true;
      toggle.disabled = settings.enabled !== true;
    });

    if (blockedCountEl) {
      blockedCountEl.textContent = String(settings.blockedCount || 0);
    }

    if (!settings.enabled) {
      setStatus('Защита выключена');
      return;
    }

    var activeSites = countEnabledSites(settings);
    if (activeSites === 0) {
      setStatus('Нет включённых сайтов');
    } else {
      setStatus('Защита активна на ' + activeSites + ' сайт(ах)');
    }
  }

  function load() {
    if (typeof StopKluchSettings === 'undefined') {
      setStatus('Ошибка загрузки настроек');
      return;
    }

    StopKluchSettings.getSettings(function (err, settings) {
      if (err) {
        setStatus('Не удалось прочитать настройки');
        return;
      }
      render(settings);
    });
  }

  if (enabledToggle) {
    enabledToggle.addEventListener('change', function () {
      StopKluchSettings.setSettings(
        { enabled: enabledToggle.checked === true },
        function (err, settings) {
          if (err) {
            setStatus('Не удалось сохранить');
            load();
            return;
          }
          render(settings);
        }
      );
    });
  }

  siteToggles.forEach(function (toggle) {
    toggle.addEventListener('change', function () {
      var key = toggle.getAttribute('data-site-key');
      var patch = {};
      patch[key] = toggle.checked === true;
      StopKluchSettings.setSettings(patch, function (err, settings) {
        if (err) {
          setStatus('Не удалось сохранить');
          load();
          return;
        }
        render(settings);
      });
    });
  });

  if (resetButton) {
    resetButton.addEventListener('click', function () {
      StopKluchSettings.resetStats(function (err, settings) {
        if (err) {
          setStatus('Не удалось сбросить счётчик');
          return;
        }
        render(settings);
        setStatus('Счётчик сброшен');
      });
    });
  }

  load();
})();
