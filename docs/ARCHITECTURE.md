# ARCHITECTURE — как связаны модули

Этот файл описывает связи между модулями «с высоты птичьего полёта».
Перед изменением кода смотрите также `MODULE.md` конкретного модуля
и `MODULE.md` его прямых зависимостей.

## Схема (Community, этот репозиторий)

```
┌─────────────────┐
│   src/detector   │  Чистая логика секретов. Без DOM, Chrome API и сети.
│  scanText(text)  │  Файл: scanText.js · описание: MODULE.md
└────────┬─────────┘
         │ используется
         ▼
┌──────────────────┐         ┌────────────────────┐
│   src/content     │────────▶│   src/shared        │
│  перехват отправки│ читает/ │  settings.js        │
│  overlay, адаптеры│  пишет  │  chrome.storage     │
│  main.js          │         │  MODULE.md          │
└──────────────────┘         └──────────┬─────────┘
                                        │
                                        │ читает/пишет
                                        ▼
                               ┌──────────────────┐
                               │   src/popup       │
                               │  вкл/выкл, сайты, │
                               │  счётчик          │
                               └──────────────────┘
```

Кратко: **detector** только анализирует текст; **content** ловит отправку на сайте; **shared** хранит настройки; **popup** даёт пользователю тумблеры.

## Куда смотреть при задаче

- Паттерны / точность детекции → `src/detector/MODULE.md`.
- Перехват отправки / сайты / overlay → `src/content/MODULE.md`
  + `src/detector/MODULE.md` + при настройках защиты `src/shared/MODULE.md`.
- Настройки / статистика / storage → `src/popup/MODULE.md` + `src/shared/MODULE.md`
  (detector не нужен).
- Несколько модулей сразу → все затронутые `MODULE.md`; публичный интерфейс
  не менять молча.

## Порядок подключения (Manifest V3)

В `content_scripts` скрипты идут в таком порядке:

1. `src/detector/scanText.js`
2. `src/shared/settings.js`
3. `src/content/adapters/common.js`
4. адаптеры сайтов: `chatgpt.js`, `claude.js`, `gigachat.js`, `deepseek.js`
5. `src/content/overlay.js`
6. `src/content/main.js` (выбор адаптера по hostname)

Popup: `src/popup/popup.html` → `settings.js` + `popup.js` (без detector).

Сайты и разрешения — в корневом `manifest.json`.

Classic scripts (без bundler и без ES-модулей) — для Chrome, Edge и Яндекс.Браузера.

## Граница архитектуры

Только Community. PRO в этот репозиторий не входит (см. `docs/PRODUCT_BOUNDARIES.md`).

## История изменений
- 2026-07-22: в схему добавлен `src/shared`; уточнены зависимости popup/content.
- 2026-07-22: схема без Cursor-шума, только Community.
