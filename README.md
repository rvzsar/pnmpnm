# BPM-редактор

Быстрый и удобный редактор BPMN 2.0 для браузера на базе `bpmn-js`.

## Стек

- Vite 8 + TypeScript 6
- Svelte 5 (только UI-оболочка)
- bpmn-js 18 / diagram-js 15 (BPMN-моделировщик)
- camunda-bpmn-moddle (атрибуты расширений Camunda)
- IndexedDB (`idb`) для автосохранения
- vite-plugin-pwa
- Vitest + Playwright

Обоснование: [docs/STACK.md](docs/STACK.md). Правила: [docs/BEST-PRACTICES.md](docs/BEST-PRACTICES.md). Архитектура: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Скрипты

```sh
npm run dev        # dev-сервер
npm run build      # production-сборка
npm run preview    # предпросмотр сборки
npm run check      # svelte-check + TypeScript
npm test           # юнит-тесты
npm run test:e2e   # Playwright (нужен браузер)
```

## Деплой

Vercel, статическая сборка:

- Build command: `npm run build`
- Output directory: `dist`

`vercel.json` включает immutable-кэширование для хэшированных ассетов и no-cache для service worker и манифеста. Серверный рантайм не нужен.

## Примечания

- TypeScript закреплён на 6.x: `svelte-check` 4.x пока не поддерживает TypeScript 7.
- bpmn-js распространяется по лицензии bpmn.io. Видимый watermark убран только для образовательного некоммерческого использования на основании разрешения от 2026-12-07 (см. [docs/PERMISSIONS.md](docs/PERMISSIONS.md)); для коммерческого использования нужно отдельное письменное разрешение.