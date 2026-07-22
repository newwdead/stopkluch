/**
 * Локальные настройки и числовая статистика (chrome.storage.local).
 * Без текста сообщений и без полных секретов.
 */
(function (root, factory) {
  'use strict';

  var api = factory();

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }

  root.StopKluchSettings = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';

  var SITE_KEYS = {
    chatgpt: 'siteChatgpt',
    claude: 'siteClaude',
    gigachat: 'siteGigachat',
    deepseek: 'siteDeepseek'
  };

  var STORAGE_KEYS = {
    enabled: 'enabled',
    siteChatgpt: 'siteChatgpt',
    siteClaude: 'siteClaude',
    siteGigachat: 'siteGigachat',
    siteDeepseek: 'siteDeepseek',
    blockedCount: 'blockedCount'
  };

  var DEFAULTS = {
    enabled: true,
    siteChatgpt: true,
    siteClaude: true,
    siteGigachat: true,
    siteDeepseek: true,
    blockedCount: 0
  };

  function hasStorage() {
    return (
      typeof chrome !== 'undefined' &&
      chrome.storage &&
      chrome.storage.local &&
      typeof chrome.storage.local.get === 'function'
    );
  }

  function normalizeSettings(raw) {
    var data = raw || {};
    return {
      enabled: data.enabled !== false,
      siteChatgpt: data.siteChatgpt !== false,
      siteClaude: data.siteClaude !== false,
      siteGigachat: data.siteGigachat !== false,
      siteDeepseek: data.siteDeepseek !== false,
      blockedCount:
        typeof data.blockedCount === 'number' && data.blockedCount >= 0
          ? Math.floor(data.blockedCount)
          : 0
    };
  }

  function allStorageKeyList() {
    return [
      STORAGE_KEYS.enabled,
      STORAGE_KEYS.siteChatgpt,
      STORAGE_KEYS.siteClaude,
      STORAGE_KEYS.siteGigachat,
      STORAGE_KEYS.siteDeepseek,
      STORAGE_KEYS.blockedCount
    ];
  }

  /**
   * @param {function(Error|null, object=): void} callback
   */
  function getSettings(callback) {
    if (!hasStorage()) {
      callback(null, normalizeSettings(DEFAULTS));
      return;
    }

    chrome.storage.local.get(allStorageKeyList(), function (result) {
      if (chrome.runtime && chrome.runtime.lastError) {
        callback(new Error(chrome.runtime.lastError.message));
        return;
      }
      callback(null, normalizeSettings(result));
    });
  }

  /**
   * @param {object} patch
   * @param {function(Error|null, object=): void} [callback]
   */
  function setSettings(patch, callback) {
    var done = typeof callback === 'function' ? callback : function () {};

    if (!hasStorage()) {
      done(null, normalizeSettings(Object.assign({}, DEFAULTS, patch || {})));
      return;
    }

    getSettings(function (err, current) {
      if (err) {
        done(err);
        return;
      }

      var nextSource = {
        enabled: current.enabled,
        siteChatgpt: current.siteChatgpt,
        siteClaude: current.siteClaude,
        siteGigachat: current.siteGigachat,
        siteDeepseek: current.siteDeepseek,
        blockedCount: current.blockedCount
      };

      if (patch) {
        Object.keys(nextSource).forEach(function (key) {
          if (Object.prototype.hasOwnProperty.call(patch, key)) {
            nextSource[key] = patch[key];
          }
        });
      }

      var next = normalizeSettings(nextSource);
      var toStore = {};
      toStore[STORAGE_KEYS.enabled] = next.enabled;
      toStore[STORAGE_KEYS.siteChatgpt] = next.siteChatgpt;
      toStore[STORAGE_KEYS.siteClaude] = next.siteClaude;
      toStore[STORAGE_KEYS.siteGigachat] = next.siteGigachat;
      toStore[STORAGE_KEYS.siteDeepseek] = next.siteDeepseek;
      toStore[STORAGE_KEYS.blockedCount] = next.blockedCount;

      chrome.storage.local.set(toStore, function () {
        if (chrome.runtime && chrome.runtime.lastError) {
          done(new Error(chrome.runtime.lastError.message));
          return;
        }
        done(null, next);
      });
    });
  }

  function incrementBlockedCount(callback) {
    var done = typeof callback === 'function' ? callback : function () {};

    getSettings(function (err, current) {
      if (err) {
        done(err);
        return;
      }

      var nextCount = current.blockedCount + 1;
      setSettings({ blockedCount: nextCount }, function (setErr, next) {
        if (setErr) {
          done(setErr);
          return;
        }
        done(null, next.blockedCount);
      });
    });
  }

  function resetStats(callback) {
    setSettings({ blockedCount: 0 }, callback);
  }

  /**
   * @param {object} settings
   * @param {string} siteId chatgpt|claude|gigachat|deepseek
   * @returns {boolean}
   */
  function isProtectionActiveForSite(settings, siteId) {
    var s = normalizeSettings(settings);
    if (s.enabled !== true) {
      return false;
    }

    var key = SITE_KEYS[siteId];
    if (!key) {
      return false;
    }
    return s[key] === true;
  }

  /** @deprecated используйте isProtectionActiveForSite(..., 'chatgpt') */
  function isProtectionActiveForChatgpt(settings) {
    return isProtectionActiveForSite(settings, 'chatgpt');
  }

  function onChanged(listener) {
    if (
      !hasStorage() ||
      !chrome.storage.onChanged ||
      typeof chrome.storage.onChanged.addListener !== 'function'
    ) {
      return;
    }

    chrome.storage.onChanged.addListener(function (changes, areaName) {
      if (areaName !== 'local') {
        return;
      }
      getSettings(function (err, settings) {
        if (err) {
          return;
        }
        listener(settings);
      });
    });
  }

  return {
    STORAGE_KEYS: STORAGE_KEYS,
    SITE_KEYS: SITE_KEYS,
    DEFAULTS: DEFAULTS,
    getSettings: getSettings,
    setSettings: setSettings,
    incrementBlockedCount: incrementBlockedCount,
    resetStats: resetStats,
    isProtectionActiveForSite: isProtectionActiveForSite,
    isProtectionActiveForChatgpt: isProtectionActiveForChatgpt,
    onChanged: onChanged,
    normalizeSettings: normalizeSettings
  };
});
