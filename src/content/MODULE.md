# Модуль: content

## Назначение
Инжектируется на страницы поддерживаемых AI-чатов. Перехватывает отправку,
прогоняет текст через `detector`, блокирует при секрете и показывает overlay.

## Входные данные
- Сайты: ChatGPT, Claude, GigaChat, DeepSeek (см. `manifest.json`).
- События: `keydown` (Enter без Shift), `beforeinput`, `pointerdown`/`click`, `submit`.
- Активный адаптер выбирается по `location.hostname`.

## Выходные данные
- Блокировка при `recommendedAction: "block"` и включённой защите сайта.
- Overlay: маскировать / отмена / всё равно отправить (повторный жест).
- Счётчик `blockedCount` увеличивается только числом.

## Зависимости
- `src/detector`
- `src/shared/settings.js`
- `src/content/adapters/common.js`
- `src/content/adapters/{chatgpt,claude,gigachat,deepseek}.js`
- `src/content/overlay.js`

## Публичный интерфейс
- `StopKluchAdapters.<siteId>`
- `main.js` — оркестрация

## История изменений
- 2026-07-22: подписи overlay для бытовых находок (карта, пароль, СНИЛС,
  паспорт, сидфраза); консоль v0.2.1.
- 2026-07-22: этап F — версия 0.2.0, маркер консоли обновлён.
- 2026-07-22: v0.1.2 — отдельный адаптер DeepSeek под #chat-input и ds-icon-button.
- 2026-07-22: исправлена рекурсия в common-адаптере (ломала Claude/GigaChat/DeepSeek).
- 2026-07-22: этап E — Claude, GigaChat, DeepSeek + роутер адаптеров.
- 2026-07-21: этап D — настройки и счётчик.
- 2026-07-21: этап C — ChatGPT end-to-end.
