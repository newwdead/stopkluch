# Модуль: shared/settings

## Назначение
Локальные настройки и числовая статистика в `chrome.storage.local`.

## Ключи storage
- `enabled` — общий выключатель
- `siteChatgpt`, `siteClaude`, `siteGigachat`, `siteDeepseek` — защита по сайту
- `blockedCount` — число остановленных отправок

## Публичный интерфейс
- `getSettings` / `setSettings`
- `incrementBlockedCount` / `resetStats`
- `isProtectionActiveForSite(settings, siteId)`
- `isProtectionActiveForChatgpt` (совместимость)
- `onChanged`

## История изменений
- 2026-07-22: этап E — ключи для Claude, GigaChat, DeepSeek.
- 2026-07-21: этап D — создан модуль.
