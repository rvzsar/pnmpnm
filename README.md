# BPM-редактор

Быстрый и удобный редактор BPMN 2.0 для браузера на базе `bpmn-js`.

## Возможности

- Редактирование BPMN 2.0: палитра, контекстное меню, undo/redo.
- Симуляция токенов: анимация прохождения процесса, пауза, скорость и журнал.
- Онбординг: первый экран с шаблонами, простой режим палитры, автоимена элементов и проверка качества схемы.
- Панель свойств: имя, документация, исполняемость, Camunda-исполнитель и группы кандидатов, условие перехода.
- Автосохранение в IndexedDB и восстановление после перезагрузки.
- Открытие и сохранение `.bpmn`, меню «Экспорт» с SVG и PNG (2x).
- Встроенная справка по BPMN и редактору на основе статьи Сбера на Хабре.
- PWA и полностью русский интерфейс.

## Стек

- Vite 8 + TypeScript 6
- Svelte 5 (только UI-оболочка)
- bpmn-js 18 / diagram-js 15 (BPMN-моделировщик)
- camunda-bpmn-moddle (атрибуты расширений Camunda)
- IndexedDB (`idb`) для автосохранения
- vite-plugin-pwa
- Vitest + Playwright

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
