/**
 * Детектор секретов.
 * Чистая логика без DOM, Chrome API и сети.
 * Полные значения секретов в консоль не выводятся.
 * Включает технические и бытовые правила (пароли, карты, сидфразы).
 *
 * UMD: в браузере — globalThis.StopKluchDetector,
 * в Node — module.exports (для тестов).
 */
(function (root, factory) {
  'use strict';

  var api = factory();

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }

  root.StopKluchDetector = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';

  var CONFIDENCE = {
    HIGH: 'high',
    MEDIUM: 'medium',
    LOW: 'low'
  };

  var ACTION = {
    BLOCK: 'block',
    WARN: 'warn'
  };

  /**
   * Нормализация текста перед сканированием.
   * Не удаляет содержимое секретов, только унифицирует представление.
   * @param {string} text
   * @returns {string}
   */
  function normalizeText(text) {
    if (typeof text !== 'string') {
      return '';
    }

    var normalized = text;

    if (typeof normalized.normalize === 'function') {
      normalized = normalized.normalize('NFKC');
    }

    // Убираем zero-width и BOM, унифицируем переносы строк.
    normalized = normalized
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n');

    return normalized;
  }

  /**
   * Маскирует секрет: видны только края, середина скрыта.
   * @param {string} value
   * @returns {string}
   */
  function maskSecret(value) {
    if (typeof value !== 'string' || value.length === 0) {
      return '***';
    }

    if (/-----BEGIN[\s\S]*PRIVATE KEY-----/.test(value)) {
      return '-----BEGIN PRIVATE KEY-----***';
    }

    if (value.length <= 8) {
      return value.charAt(0) + '***';
    }

    if (value.length <= 12) {
      return value.slice(0, 2) + '***' + value.slice(-2);
    }

    return value.slice(0, 4) + '***' + value.slice(-4);
  }

  /**
   * @param {object} params
   * @returns {object}
   */
  function createMatch(params) {
    return {
      ruleId: params.ruleId,
      type: params.type,
      start: params.start,
      end: params.end,
      maskedValue: maskSecret(params.value),
      confidence: params.confidence,
      recommendedAction: params.recommendedAction
    };
  }

  function pushUnique(matches, match) {
    for (var i = 0; i < matches.length; i += 1) {
      var existing = matches[i];
      if (existing.start === match.start && existing.end === match.end) {
        if (confidenceRank(match.confidence) > confidenceRank(existing.confidence)) {
          matches[i] = match;
        }
        return;
      }
      // Перекрытие: оставляем более уверенное / более длинное совпадение.
      if (rangesOverlap(existing, match)) {
        if (shouldPrefer(match, existing)) {
          matches[i] = match;
        }
        return;
      }
    }
    matches.push(match);
  }

  function rangesOverlap(a, b) {
    return a.start < b.end && b.start < a.end;
  }

  function confidenceRank(level) {
    if (level === CONFIDENCE.HIGH) {
      return 3;
    }
    if (level === CONFIDENCE.MEDIUM) {
      return 2;
    }
    return 1;
  }

  function shouldPrefer(candidate, current) {
    var rankDiff =
      confidenceRank(candidate.confidence) - confidenceRank(current.confidence);
    if (rankDiff !== 0) {
      return rankDiff > 0;
    }
    return candidate.end - candidate.start > current.end - current.start;
  }

  var RULES = [
    {
      id: 'aws-access-key',
      type: 'aws_access_key',
      confidence: CONFIDENCE.HIGH,
      recommendedAction: ACTION.BLOCK,
      pattern: /\b(AKIA[0-9A-Z]{16})\b/g
    },
    {
      id: 'aws-secret-key',
      type: 'aws_secret_key',
      confidence: CONFIDENCE.HIGH,
      recommendedAction: ACTION.BLOCK,
      // Только в явном контексте, чтобы не ловить случайные строки.
      pattern:
        /(?:aws[_-]?secret[_-]?access[_-]?key|aws[_-]?secret[_-]?key)\s*[=:]\s*([A-Za-z0-9/+=]{40})/gi
    },
    {
      id: 'pem-private-key',
      type: 'pem_private_key',
      confidence: CONFIDENCE.HIGH,
      recommendedAction: ACTION.BLOCK,
      pattern:
        /(-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----[\s\S]+?-----END (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/g
    },
    {
      id: 'github-token',
      type: 'github_token',
      confidence: CONFIDENCE.HIGH,
      recommendedAction: ACTION.BLOCK,
      pattern: /\b((?:gh[pousr]_|github_pat_)[A-Za-z0-9_]{20,})\b/g
    },
    {
      id: 'slack-token',
      type: 'slack_token',
      confidence: CONFIDENCE.HIGH,
      recommendedAction: ACTION.BLOCK,
      pattern: /\b(xox[baprs]-[A-Za-z0-9-]{10,})\b/g
    },
    {
      id: 'jwt',
      type: 'jwt',
      confidence: CONFIDENCE.HIGH,
      recommendedAction: ACTION.BLOCK,
      pattern:
        /\b(eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})\b/g
    },
    {
      id: 'db-connection-string',
      type: 'db_connection_string',
      confidence: CONFIDENCE.HIGH,
      recommendedAction: ACTION.BLOCK,
      pattern:
        /\b((?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|mssql|sqlserver):\/\/[^\s"'<>]+)/gi
    },
    {
      id: 'yandex-cloud-iam',
      type: 'yandex_cloud_iam',
      confidence: CONFIDENCE.HIGH,
      recommendedAction: ACTION.BLOCK,
      pattern: /\b(t1\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})\b/g
    },
    {
      id: 'keyed-secret',
      type: 'keyed_secret',
      confidence: CONFIDENCE.MEDIUM,
      recommendedAction: ACTION.BLOCK,
      // Без \\b: кириллица в JS не считается «словом», граница слова ломается.
      pattern:
        /(?:^|[^A-Za-z0-9_а-яА-ЯёЁ])((?:password|passwd|pwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|private[_-]?key|пароль|секрет|пин(?:код)?|пин-код))\s*[=:]\s*([^\s"'`,;]{4,})/gi
    }
  ];

  var NATURAL_PASSWORD_PATTERNS = [
    // «мой пароль: …», «пароль от вайфая — …»
    /(?:^|[^A-Za-z0-9_а-яА-ЯёЁ])((?:мой\s+)?пароль(?:\s+от\s+[^\s:=]{2,40})?)\s*[=:\-–—]\s*([^\s"'`,;]{4,})/gi,
    /(?:^|[^A-Za-z0-9_а-яА-ЯёЁ])(пин(?:-|\s*)?код(?:\s+от\s+[^\s:=]{2,40})?)\s*[=:\-–—]\s*([^\s"'`,;]{4,})/gi,
    /(?:^|[^A-Za-z0-9_а-яА-ЯёЁ])(код\s+от\s+(?:вайфая|вай-фая|wi-?fi|двери|замка|приложения))\s*[=:\-–—]\s*([^\s"'`,;]{4,})/gi,
    /(?:^|[^A-Za-z0-9_])((?:my\s+)?password(?:\s+is)?|passcode|wifi\s*password)\s*[=:\-–—]\s*([^\s"'`,;]{4,})/gi
  ];

  var SEED_CONTEXT_PATTERN =
    /(?:seed\s*phrase|recovery\s*phrase|mnemonic(?:\s+phrase)?|сид(?:фраз[аыуе])?|мнемоник\w*|секретн(?:ая|ые)\s+фраз)/i;

  var SEED_WORDS_PATTERN =
    /\b((?:[a-z]{3,8}\s+){11}(?:(?:[a-z]{3,8}\s+){11})?[a-z]{3,8})\b/g;

  /**
   * Оценка Шенноновской энтропии строки (биты на символ).
   * @param {string} value
   * @returns {number}
   */
  function shannonEntropy(value) {
    var freq = Object.create(null);
    var i;
    for (i = 0; i < value.length; i += 1) {
      var ch = value.charAt(i);
      freq[ch] = (freq[ch] || 0) + 1;
    }

    var entropy = 0;
    var len = value.length;
    Object.keys(freq).forEach(function (key) {
      var p = freq[key] / len;
      entropy -= p * Math.log2(p);
    });

    return entropy;
  }

  /**
   * Высокая энтропия — только предупреждение, не жёсткая блокировка.
   * @param {string} text
   * @param {Array<object>} matches
   */
  function collectEntropySignals(text, matches) {
    var tokenPattern = /\b([A-Za-z0-9+/=_\-]{32,})\b/g;
    var found;

    while ((found = tokenPattern.exec(text)) !== null) {
      var token = found[1];

      // Уже покрыто более точным правилом.
      var covered = matches.some(function (match) {
        return found.index >= match.start && found.index + token.length <= match.end;
      });
      if (covered) {
        continue;
      }

      // Похоже на UUID / обычный идентификатор — пропускаем.
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)) {
        continue;
      }

      var entropy = shannonEntropy(token);
      if (entropy < 4.5) {
        continue;
      }

      pushUnique(
        matches,
        createMatch({
          ruleId: 'high-entropy',
          type: 'high_entropy',
          start: found.index,
          end: found.index + token.length,
          value: token,
          confidence: CONFIDENCE.LOW,
          recommendedAction: ACTION.WARN
        })
      );
    }
  }

  function applyRules(text, matches) {
    RULES.forEach(function (rule) {
      rule.pattern.lastIndex = 0;
      var found;

      while ((found = rule.pattern.exec(text)) !== null) {
        var value =
          rule.id === 'keyed-secret'
            ? found[1] + '=' + found[2]
            : found[1] || found[0];

        // Для keyed-secret маскируем только значение, а тип виден по rule.
        var maskSource =
          rule.id === 'keyed-secret' ? String(found[2]) : value;

        // Плейсхолдеры отсекаем только у key=value, иначе ломаются
        // легитимные тестовые образцы вроде AKIA...EXAMPLE.
        if (rule.id === 'keyed-secret' && isPlaceholder(maskSource)) {
          continue;
        }

        // Для pin/пароль короче 6 символов — только если ключ похож на пин.
        if (
          rule.id === 'keyed-secret' &&
          maskSource.length < 6 &&
          !isPinLikeKey(found[1])
        ) {
          continue;
        }

        var start =
          rule.id === 'keyed-secret'
            ? found.index + found[0].indexOf(found[2])
            : found.index;
        var end = start + maskSource.length;

        pushUnique(
          matches,
          createMatch({
            ruleId: rule.id,
            type: rule.type,
            start: start,
            end: end,
            value: maskSource,
            confidence: rule.confidence,
            recommendedAction: rule.recommendedAction
          })
        );
      }
    });
  }

  function isPinLikeKey(key) {
    var lower = String(key).toLowerCase();
    return (
      lower.indexOf('пин') !== -1 ||
      lower.indexOf('pin') !== -1 ||
      lower === 'pwd'
    );
  }

  function isPlaceholder(value) {
    var lower = String(value).toLowerCase();
    return (
      lower === 'password' ||
      lower === 'secret' ||
      lower === 'changeme' ||
      lower === 'your_password' ||
      lower === 'xxx' ||
      lower === '...' ||
      lower === 'пароль' ||
      lower === 'пример' ||
      lower.indexOf('example') !== -1 ||
      lower.indexOf('placeholder') !== -1
    );
  }

  /**
   * Бытовые фразы с паролем / пин-кодом (RU и EN).
   * @param {string} text
   * @param {Array<object>} matches
   */
  function collectNaturalPasswords(text, matches) {
    NATURAL_PASSWORD_PATTERNS.forEach(function (pattern) {
      pattern.lastIndex = 0;
      var found;
      while ((found = pattern.exec(text)) !== null) {
        var maskSource = String(found[2]);
        if (isPlaceholder(maskSource)) {
          continue;
        }
        if (maskSource.length < 4) {
          continue;
        }
        if (maskSource.length < 6 && !isPinLikeKey(found[1])) {
          continue;
        }

        var start = found.index + found[0].indexOf(maskSource);
        var end = start + maskSource.length;

        pushUnique(
          matches,
          createMatch({
            ruleId: 'natural-password',
            type: 'natural_password',
            start: start,
            end: end,
            value: maskSource,
            confidence: CONFIDENCE.MEDIUM,
            recommendedAction: ACTION.BLOCK
          })
        );
      }
    });
  }

  /**
   * Проверка контрольной суммы платёжной карты (Luhn).
   * @param {string} digits
   * @returns {boolean}
   */
  function passesLuhn(digits) {
    var sum = 0;
    var alternate = false;
    var i;
    for (i = digits.length - 1; i >= 0; i -= 1) {
      var n = digits.charCodeAt(i) - 48;
      if (alternate) {
        n *= 2;
        if (n > 9) {
          n -= 9;
        }
      }
      sum += n;
      alternate = !alternate;
    }
    return sum % 10 === 0;
  }

  /**
   * Номера банковских карт (13–19 цифр) с проверкой Луна.
   * @param {string} text
   * @param {Array<object>} matches
   */
  function collectPaymentCards(text, matches) {
    // Группы цифр с пробелами/дефисами: 4111 1111 1111 1111
    var pattern = /(?<![0-9])((?:\d[ \-]*?){13,19})(?![0-9])/g;
    var found;

    while ((found = pattern.exec(text)) !== null) {
      var raw = found[1];
      var digits = raw.replace(/[^\d]/g, '');
      if (digits.length < 13 || digits.length > 19) {
        continue;
      }
      // Отсекаем похожие на телефон / подряд идущие нули без структуры.
      if (/^0+$/.test(digits) || /^(\d)\1+$/.test(digits)) {
        continue;
      }
      if (!passesLuhn(digits)) {
        continue;
      }

      pushUnique(
        matches,
        createMatch({
          ruleId: 'payment-card',
          type: 'payment_card',
          start: found.index,
          end: found.index + raw.length,
          value: digits,
          confidence: CONFIDENCE.HIGH,
          recommendedAction: ACTION.BLOCK
        })
      );
    }
  }

  /**
   * Мнемоническая (сид) фраза: 12 или 24 коротких латинских слова рядом
   * с явным контекстом («seed phrase», «сидфраза» и т.п.).
   * @param {string} text
   * @param {Array<object>} matches
   */
  function collectSeedPhrases(text, matches) {
    if (!SEED_CONTEXT_PATTERN.test(text)) {
      return;
    }

    SEED_WORDS_PATTERN.lastIndex = 0;
    var found;
    while ((found = SEED_WORDS_PATTERN.exec(text)) !== null) {
      var phrase = found[1];
      var words = phrase.trim().split(/\s+/);
      if (words.length !== 12 && words.length !== 24) {
        continue;
      }

      pushUnique(
        matches,
        createMatch({
          ruleId: 'crypto-seed',
          type: 'crypto_seed',
          start: found.index,
          end: found.index + phrase.length,
          value: phrase,
          confidence: CONFIDENCE.MEDIUM,
          recommendedAction: ACTION.BLOCK
        })
      );
    }
  }

  /**
   * Контрольная сумма СНИЛС (9 цифр → 2 контрольных).
   * @param {string} nine
   * @returns {number}
   */
  function snilsCheckDigits(nine) {
    var sum = 0;
    var i;
    for (i = 0; i < 9; i += 1) {
      sum += (nine.charCodeAt(i) - 48) * (9 - i);
    }
    var check = sum % 101;
    if (check === 100) {
      check = 0;
    }
    return check;
  }

  /**
   * СНИЛС с проверкой контрольной суммы — мягкий warn без жёсткой
   * блокировки по одним цифрам (мало ложных срабатываний при checksum).
   * Для защиты детей блокируем при валидной сумме.
   * @param {string} text
   * @param {Array<object>} matches
   */
  function collectSnils(text, matches) {
    var pattern =
      /(?<![0-9])(\d{3}[-\s]?\d{3}[-\s]?\d{3}[-\s]?\d{2})(?![0-9])/g;
    var found;

    while ((found = pattern.exec(text)) !== null) {
      var raw = found[1];
      var digits = raw.replace(/[^\d]/g, '');
      if (digits.length !== 11) {
        continue;
      }
      var nine = digits.slice(0, 9);
      var expected = snilsCheckDigits(nine);
      var actual = parseInt(digits.slice(9), 10);
      if (expected !== actual) {
        continue;
      }

      pushUnique(
        matches,
        createMatch({
          ruleId: 'snils',
          type: 'snils',
          start: found.index,
          end: found.index + raw.length,
          value: digits,
          confidence: CONFIDENCE.MEDIUM,
          recommendedAction: ACTION.BLOCK
        })
      );
    }
  }

  /**
   * Паспорт РФ только при явном контексте («паспорт», «серия»).
   * @param {string} text
   * @param {Array<object>} matches
   */
  function collectRussianPassport(text, matches) {
    var pattern =
      /(?:паспорт(?:а|у|ом)?|серия\s+паспорта|passport)\s*[:№#]?\s*(\d{2}\s?\d{2})\s*[.,]?\s*(?:№|N|n|номер)?\s*(\d{6})/gi;
    var found;

    while ((found = pattern.exec(text)) !== null) {
      var series = found[1].replace(/\s/g, '');
      var number = found[2];
      var value = series + number;
      var start = found.index + found[0].indexOf(found[1]);
      var end = found.index + found[0].length;

      pushUnique(
        matches,
        createMatch({
          ruleId: 'ru-passport',
          type: 'ru_passport',
          start: start,
          end: end,
          value: value,
          confidence: CONFIDENCE.MEDIUM,
          recommendedAction: ACTION.BLOCK
        })
      );
    }
  }

  /**
   * Сканирует текст на возможные секреты и чувствительные данные.
   * @param {string} text
   * @returns {Array<object>}
   */
  function scanText(text) {
    if (typeof text !== 'string' || text.length === 0) {
      return [];
    }

    var normalized = normalizeText(text);
    if (!normalized) {
      return [];
    }

    var matches = [];
    applyRules(normalized, matches);
    collectNaturalPasswords(normalized, matches);
    collectPaymentCards(normalized, matches);
    collectSeedPhrases(normalized, matches);
    collectSnils(normalized, matches);
    collectRussianPassport(normalized, matches);
    collectEntropySignals(normalized, matches);

    matches.sort(function (a, b) {
      return a.start - b.start;
    });

    return matches;
  }

  return {
    scanText: scanText,
    normalizeText: normalizeText,
    maskSecret: maskSecret,
    CONFIDENCE: CONFIDENCE,
    ACTION: ACTION
  };
});
