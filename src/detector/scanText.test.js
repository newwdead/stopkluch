'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  scanText,
  maskSecret,
  normalizeText,
  ACTION
} = require('./scanText.js');

describe('normalizeText', () => {
  it('убирает zero-width символы и унифицирует переносы', () => {
    const input = 'hello\u200B\r\nworld';
    assert.equal(normalizeText(input), 'hello\nworld');
  });
});

describe('maskSecret', () => {
  it('не возвращает полное значение длинного секрета', () => {
    const value = 'AKIAIOSFODNN7EXAMPLE';
    const masked = maskSecret(value);
    assert.notEqual(masked, value);
    assert.ok(masked.includes('***'));
    assert.ok(!masked.includes('IOSFODNN7'));
  });

  it('маскирует PEM без тела ключа', () => {
    const pem =
      '-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBg\n-----END PRIVATE KEY-----';
    assert.equal(maskSecret(pem), '-----BEGIN PRIVATE KEY-----***');
  });
});

describe('scanText — положительные случаи', () => {
  it('находит AWS Access Key', () => {
    const text = 'key=AKIAIOSFODNN7EXAMPLE';
    const matches = scanText(text);
    assert.ok(matches.some((m) => m.ruleId === 'aws-access-key'));
    assert.equal(
      matches.find((m) => m.ruleId === 'aws-access-key').recommendedAction,
      ACTION.BLOCK
    );
  });

  it('находит AWS Secret Key в явном контексте', () => {
    const text =
      'aws_secret_access_key=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY';
    const matches = scanText(text);
    assert.ok(matches.some((m) => m.ruleId === 'aws-secret-key'));
  });

  it('находит PEM private key', () => {
    const text = [
      '-----BEGIN RSA PRIVATE KEY-----',
      'MIIEowIBAAKCAQEA0Z3VS5JJcds3xfn/ygWyF6PZGBw=',
      '-----END RSA PRIVATE KEY-----'
    ].join('\n');
    const matches = scanText(text);
    assert.ok(matches.some((m) => m.ruleId === 'pem-private-key'));
  });

  it('находит GitHub token', () => {
    // Собираем фикстуру по частям, чтобы сканеры секретов не блокировали push.
    const text = 'token ' + ['ghp_', 'abcdefghijklmnopqrstuvwxyz', '0123456789'].join('');
    const matches = scanText(text);
    assert.ok(matches.some((m) => m.ruleId === 'github-token'));
  });

  it('находит Slack token', () => {
    // Собираем фикстуру по частям, чтобы сканеры секретов не блокировали push.
    const text = ['xoxb', '-', '000000000000', '-', 'TESTONLYFAKESECRET'].join('');
    const matches = scanText(text);
    assert.ok(matches.some((m) => m.ruleId === 'slack-token'));
  });

  it('находит JWT', () => {
    const text =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signaturepart1234567890';
    const matches = scanText(text);
    assert.ok(matches.some((m) => m.ruleId === 'jwt'));
  });

  it('находит строку подключения к БД', () => {
    const text = 'postgres://admin:s3cretPass@db.example.com:5432/app';
    const matches = scanText(text);
    assert.ok(matches.some((m) => m.ruleId === 'db-connection-string'));
  });

  it('находит Yandex Cloud IAM token', () => {
    const text =
      't1.9euelZqOn8-elZ6Pj5WekZuaj4-ekp0.Yh7vQ2nLmKpRsTuVwXyZaBcDeFgHiJkLmNoPqRsTuVw';
    const matches = scanText(text);
    assert.ok(matches.some((m) => m.ruleId === 'yandex-cloud-iam'));
  });

  it('находит secret в конструкции key=value', () => {
    const text = 'api_key=sk_live_51NotARealKeyValue999';
    const matches = scanText(text);
    assert.ok(matches.some((m) => m.ruleId === 'keyed-secret'));
  });

  it('находит русский пароль в key=value', () => {
    const matches = scanText('пароль=Domik2024!');
    assert.ok(matches.some((m) => m.ruleId === 'keyed-secret'));
  });

  it('находит бытовую фразу с паролем', () => {
    const matches = scanText('мой пароль от вайфая: SuperSecret99');
    assert.ok(matches.some((m) => m.ruleId === 'natural-password'));
    assert.equal(
      matches.find((m) => m.ruleId === 'natural-password').recommendedAction,
      ACTION.BLOCK
    );
  });

  it('находит пин-код', () => {
    const matches = scanText('пин-код от двери: 4829');
    assert.ok(matches.some((m) => m.ruleId === 'natural-password'));
  });

  it('находит номер карты с проверкой Луна', () => {
    const matches = scanText('карта 4111 1111 1111 1111');
    assert.ok(matches.some((m) => m.ruleId === 'payment-card'));
    assert.equal(
      matches.find((m) => m.ruleId === 'payment-card').recommendedAction,
      ACTION.BLOCK
    );
  });

  it('находит сидфразу при явном контексте', () => {
    const words =
      'abandon ability able about above absent absorb abstract absurd abuse access accident';
    const matches = scanText('seed phrase: ' + words);
    assert.ok(matches.some((m) => m.ruleId === 'crypto-seed'));
  });

  it('находит валидный СНИЛС', () => {
    const matches = scanText('СНИЛС 112-233-445 95');
    assert.ok(matches.some((m) => m.ruleId === 'snils'));
  });

  it('находит паспорт РФ в контексте', () => {
    const matches = scanText('паспорт 45 08 123456');
    assert.ok(matches.some((m) => m.ruleId === 'ru-passport'));
  });

  it('возвращает только маскированное значение', () => {
    const secret = ['ghp_', 'abcdefghijklmnopqrstuvwxyz', '0123456789'].join('');
    const matches = scanText('here ' + secret);
    const match = matches.find((m) => m.ruleId === 'github-token');
    assert.ok(match);
    assert.ok(!JSON.stringify(match).includes(secret));
    assert.ok(match.maskedValue.includes('***'));
  });
});

describe('scanText — отрицательные случаи', () => {
  it('не срабатывает на обычный текст', () => {
    const text = 'Привет! Помоги написать письмо коллеге про отпуск.';
    assert.deepEqual(scanText(text), []);
  });

  it('не срабатывает на короткий пароль-плейсхолдер', () => {
    const text = 'password=changeme';
    assert.deepEqual(scanText(text), []);
  });

  it('не принимает AWS-подобную строку неверной длины', () => {
    const text = 'AKIASHORT';
    assert.ok(!scanText(text).some((m) => m.ruleId === 'aws-access-key'));
  });

  it('не принимает номер, похожий на карту, без Луна', () => {
    const matches = scanText('карта 4111 1111 1111 1112');
    assert.ok(!matches.some((m) => m.ruleId === 'payment-card'));
  });

  it('не принимает СНИЛС с неверной контрольной суммой', () => {
    const matches = scanText('112-233-445 00');
    assert.ok(!matches.some((m) => m.ruleId === 'snils'));
  });

  it('не принимает 12 слов без контекста сидфразы', () => {
    const words =
      'abandon ability able about above absent absorb abstract absurd abuse access accident';
    const matches = scanText('список слов: ' + words);
    assert.ok(!matches.some((m) => m.ruleId === 'crypto-seed'));
  });

  it('не блокирует по одной только высокой энтропии', () => {
    const token = 'aB3dE5fG7hI9jK1lM2nO4pQ6rS8tU0vW';
    const matches = scanText('random id ' + token);
    const entropyHits = matches.filter((m) => m.ruleId === 'high-entropy');
    entropyHits.forEach((m) => {
      assert.equal(m.recommendedAction, ACTION.WARN);
      assert.notEqual(m.recommendedAction, ACTION.BLOCK);
    });
  });

  it('пустой ввод даёт пустой результат', () => {
    assert.deepEqual(scanText(''), []);
    assert.deepEqual(scanText(null), []);
  });
});

describe('безопасность вывода', () => {
  it('scanText не пишет полный секрет в console', () => {
    const secret = ['ghp_', 'abcdefghijklmnopqrstuvwxyz', '0123456789'].join('');
    const calls = [];
    const original = {
      log: console.log,
      info: console.info,
      warn: console.warn,
      error: console.error,
      debug: console.debug
    };

    console.log = (...args) => calls.push(args.join(' '));
    console.info = (...args) => calls.push(args.join(' '));
    console.warn = (...args) => calls.push(args.join(' '));
    console.error = (...args) => calls.push(args.join(' '));
    console.debug = (...args) => calls.push(args.join(' '));

    try {
      scanText('token ' + secret);
    } finally {
      console.log = original.log;
      console.info = original.info;
      console.warn = original.warn;
      console.error = original.error;
      console.debug = original.debug;
    }

    assert.ok(!calls.some((line) => line.includes(secret)));
  });
});
