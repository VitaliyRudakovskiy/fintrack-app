# FinTrack

Приложение для учёта общих денег. React Native и Expo, один код для Android и веба.

## Что нужно

- Node.js 24 и npm
- для Android: телефон или эмулятор с [Expo Go](https://expo.dev/go) для SDK 58

## Подготовка

```bash
npm install
cp .env.example .env
```

В `.env` укажите адрес сервера API в `EXPO_PUBLIC_API_URL`:

| Где открыто приложение | Адрес |
| --- | --- |
| Браузер на этом компьютере | `http://localhost:8080` |
| Эмулятор Android | `http://10.0.2.2:8080` |
| Телефон в той же сети | `http://<IP компьютера>:8080` |

После правки `.env` перезапустите dev-сервер. Адрес боевого сервера в репозиторий не записывайте. Стартовый экран к API не обращается и открывается без запущенного сервера.

## Android

```bash
npm run start
```

- Телефон: подключите его к той же сети Wi-Fi, что и компьютер, и отсканируйте QR-код из терминала в Expo Go.
- Эмулятор: запустите его и нажмите `a` в терминале.

## Веб

```bash
npm run web
```

Приложение откроется в браузере по адресу `http://localhost:8081`.

Сборка для веба, результат в папке `dist`:

```bash
npx expo export -p web
```

## Проверки

```bash
npm run typecheck
npm run lint
npm test
```

## Шрифт

Файлы в `assets/fonts` собраны из пакета `@expo-google-fonts/golos-text` с правкой ширины цифр. После обновления пакета соберите их заново:

```bash
npm run fonts
```

## Документы

- [Правила проекта](docs/rules.md)
- [Контракт API](docs/frontend-handoff.md)
