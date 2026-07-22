/**
 * Overlay-предупреждение о найденных секретах.
 * Показывает только маскированные значения, без полных секретов.
 */
(function (global) {
  'use strict';

  var ROOT_ID = 'stopkluch-overlay-root';

  var TYPE_LABELS = {
    aws_access_key: 'AWS Access Key',
    aws_secret_key: 'AWS Secret Key',
    pem_private_key: 'Приватный ключ (PEM)',
    github_token: 'GitHub-токен',
    slack_token: 'Slack-токен',
    jwt: 'JWT',
    db_connection_string: 'Строка подключения к БД',
    yandex_cloud_iam: 'Yandex Cloud IAM-токен',
    keyed_secret: 'Секрет в конструкции ключ=значение',
    natural_password: 'Пароль или пин-код в тексте',
    payment_card: 'Номер банковской карты',
    crypto_seed: 'Сидфраза криптокошелька',
    snils: 'СНИЛС',
    ru_passport: 'Паспорт РФ',
    high_entropy: 'Подозрительная высокоэнтропийная строка'
  };

  function typeLabel(type) {
    return TYPE_LABELS[type] || type || 'Возможный секрет';
  }

  function ensureStyles() {
    if (document.getElementById('stopkluch-overlay-style')) {
      return;
    }

    var style = document.createElement('style');
    style.id = 'stopkluch-overlay-style';
    style.textContent = [
      '#' + ROOT_ID + '{position:fixed;inset:0;z-index:2147483646;display:flex;',
      'align-items:center;justify-content:center;background:rgba(20,16,12,.55);',
      'font-family:Segoe UI,Tahoma,sans-serif;}',
      '#' + ROOT_ID + ' .sk-card{width:min(440px,92vw);background:#f7f4ef;color:#1f1a14;',
      'border-radius:12px;padding:20px;box-shadow:0 16px 40px rgba(0,0,0,.28);}',
      '#' + ROOT_ID + ' h2{margin:0 0 8px;font-size:18px;color:#0f6b5c;}',
      '#' + ROOT_ID + ' p{margin:0 0 12px;font-size:14px;line-height:1.4;}',
      '#' + ROOT_ID + ' .sk-note{color:#5c534a;font-size:12px;}',
      '#' + ROOT_ID + ' ul{margin:0 0 16px;padding-left:18px;}',
      '#' + ROOT_ID + ' li{margin:0 0 6px;font-size:13px;}',
      '#' + ROOT_ID + ' code{font-family:Consolas,monospace;background:#ebe6de;padding:1px 4px;',
      'border-radius:4px;}',
      '#' + ROOT_ID + ' .sk-actions{display:flex;flex-wrap:wrap;gap:8px;}',
      '#' + ROOT_ID + ' button{border:0;border-radius:8px;padding:10px 12px;font-size:13px;',
      'cursor:pointer;}',
      '#' + ROOT_ID + ' .sk-primary{background:#0f6b5c;color:#fff;}',
      '#' + ROOT_ID + ' .sk-secondary{background:#e7e1d7;color:#1f1a14;}',
      '#' + ROOT_ID + ' .sk-danger{background:#8a2f1d;color:#fff;}',
      '#stopkluch-hint{position:fixed;left:50%;top:16px;bottom:auto;transform:translateX(-50%);',
      'z-index:2147483647;max-width:min(420px,92vw);background:#0f6b5c;color:#fff;',
      'padding:12px 16px;border-radius:10px;font:14px/1.4 Segoe UI,Tahoma,sans-serif;',
      'box-shadow:0 10px 28px rgba(0,0,0,.28);pointer-events:none;}'
    ].join('');
    document.documentElement.appendChild(style);
  }

  function closeOverlay() {
    var root = document.getElementById(ROOT_ID);
    if (root && root.parentNode) {
      root.parentNode.removeChild(root);
    }
  }

  function isOpen() {
    return !!document.getElementById(ROOT_ID);
  }

  function hideHint() {
    var hint = document.getElementById('stopkluch-hint');
    if (hint && hint.parentNode) {
      hint.parentNode.removeChild(hint);
    }
  }

  /**
   * Краткая подсказка без секретов (например после «Отправить как есть»).
   * @param {string} message
   * @param {number} [durationMs]
   */
  function showHint(message, durationMs) {
    ensureStyles();
    hideHint();

    var hint = document.createElement('div');
    hint.id = 'stopkluch-hint';
    hint.setAttribute('role', 'status');
    hint.textContent = String(message || '');
    document.documentElement.appendChild(hint);

    var timeout = typeof durationMs === 'number' ? durationMs : 12000;
    setTimeout(function () {
      hideHint();
    }, timeout);
  }

  /**
   * @param {object} options
   * @param {Array<object>} options.matches
   * @param {function} options.onMask
   * @param {function} options.onCancel
   * @param {function} options.onSendAnyway
   */
  function showWarning(options) {
    ensureStyles();
    closeOverlay();

    var matches = (options && options.matches) || [];
    var root = document.createElement('div');
    root.id = ROOT_ID;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'СтопКлюч: обнаружен возможный секрет');

    var listHtml = matches
      .map(function (match) {
        return (
          '<li><strong>' +
          escapeHtml(typeLabel(match.type)) +
          '</strong>: <code>' +
          escapeHtml(match.maskedValue || '***') +
          '</code></li>'
        );
      })
      .join('');

    root.innerHTML =
      '<div class="sk-card">' +
      '<h2>Возможный секрет в сообщении</h2>' +
      '<p>Отправка остановлена. Проверка выполнена локально в браузере — текст никуда не отправлялся.</p>' +
      '<ul>' +
      listHtml +
      '</ul>' +
      '<p class="sk-note">Полные значения секретов не показываются и не сохраняются.</p>' +
      '<p class="sk-note">«Всё равно отправить»: затем нажмите Enter или кнопку отправки ChatGPT ещё раз.</p>' +
      '<div class="sk-actions">' +
      '<button type="button" class="sk-primary" data-sk-action="mask">Удалить / замаскировать</button>' +
      '<button type="button" class="sk-secondary" data-sk-action="cancel">Отмена</button>' +
      '<button type="button" class="sk-danger" data-sk-action="send">Всё равно отправить</button>' +
      '</div></div>';

    root.addEventListener('click', function (event) {
      var target = event.target;
      if (!target || !target.getAttribute) {
        return;
      }
      var action = target.getAttribute('data-sk-action');
      if (!action) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();

      if (action === 'mask' && options.onMask) {
        options.onMask();
      } else if (action === 'cancel' && options.onCancel) {
        options.onCancel();
      } else if (action === 'send' && options.onSendAnyway) {
        options.onSendAnyway();
      }
    });

    document.documentElement.appendChild(root);
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  global.StopKluchOverlay = {
    showWarning: showWarning,
    showHint: showHint,
    hideHint: hideHint,
    close: closeOverlay,
    isOpen: isOpen
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
