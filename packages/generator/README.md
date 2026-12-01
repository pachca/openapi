# @pachca/generator

Генератор SDK из OpenAPI-спецификации для TypeScript, Python, Go, Kotlin, Swift и C#.

## Установка

```bash
npm install -g @pachca/generator
```

## Использование

```bash
# Генерация из Pachca API (по умолчанию)
npx @pachca/generator --output ./sdk --lang typescript,python,go,kotlin,swift,csharp

# Генерация из локального файла
npx @pachca/generator --spec openapi.yaml --output ./sdk --lang typescript

# Генерация из URL
npx @pachca/generator --spec https://example.com/openapi.yaml --output ./sdk --lang go
```

### Параметры

| Флаг | Описание |
| --- | --- |
| `--spec` | Путь или URL к OpenAPI 3.0 YAML спецификации (по умолчанию: `https://dev.pachca.com/openapi.yaml`) |
| `--output` | Директория для сгенерированных файлов |
| `--lang` | Целевые языки через запятую: `typescript`, `python`, `go`, `kotlin`, `swift`, `csharp`, `apps` (клиент API для встроенных приложений: `pachca.ts`, `ops.json`, `scopes.json` прямо в `--output`, его вызывает `@pachca/app-sdk`) |
| `--examples` | Генерировать `examples.json` с примерами вызовов. Если у тела запроса есть именованные примеры (`examples`), код каждого из них лежит в поле `examples` записи операции по ключу примера. |

### Программный API

```typescript
import { generate } from '@pachca/generator';

generate('openapi.yaml', './output', ['typescript', 'python']);
```

## Архитектура

```text
OpenAPI YAML → @pachca/openapi-parser → IR (transform.ts) → Генераторы языков → Исходные файлы
```

1. **Парсер** (`@pachca/openapi-parser`) — читает OpenAPI YAML, разрешает `$ref`, извлекает эндпоинты и схемы
2. **Трансформер** (`transform.ts`) — преобразует спецификацию в языконезависимое промежуточное представление (IR)
3. **Генераторы** (`lang/*.ts`) — создают идиоматичный код для каждого языка из IR

## Расширения OpenAPI

| Расширение | Уровень | Описание |
| --- | --- | --- |
| `x-error: true` | Schema | Помечает схему как тип ошибки (выбрасывается/возвращается при не-2xx) |
| `x-external-url: "paramName"` | Operation | Генерирует параметр `paramName` для динамических URL (например, загрузка в S3) |
| `x-requirements` | Operation | `auth: false` пропускает заголовок Authorization; `scope`/`plan` для метаданных |
| `x-paginated: true` | Operation | Генерирует хелпер `*All` для автоматической пагинации по всем страницам |
| `x-enum-descriptions` | Schema | Сопоставляет значения enum с человекочитаемыми описаниями |
| `x-param-names` | Parameter | Переопределяет имя параметра в SDK |
| `x-query-array: brackets` | Parameter | Массив в query уходит парами `name[]=value`, как его читает Rails, а без расширения значение повторяется под тем же именем: `name=a&name=b` |

## Генерируемые возможности

- **Типобезопасные клиенты** с методами для каждой операции
- **Хелперы курсорной пагинации** (`listChatsAll`, `list_chats_all` и т.д.) для эндпоинтов с `x-paginated`
- **Повторные запросы с `Retry-After`** при 429 Too Many Requests (до 3 попыток с экспоненциальной задержкой), а при 5xx только у идемпотентных методов GET, HEAD, OPTIONS, PUT и DELETE
- **Ответ `504` с кодом `timeout`** (поиск не уложился по времени) возвращается сразу, без повторов
- **Код статуса у каждой `ApiError`**, и ответ с ошибкой без тела или не в JSON (`404` без тела, страница прокси) тоже приходит `ApiError`: с кодом статуса и пустым списком ошибок
- **Типы enum** с описаниями, открытые для ответов: значение не из спеки разбирается без ошибки и сохраняется как есть
- **Union/дискриминированные типы** (oneOf/anyOf)
- **Поле, которое принимает значения разных видов JSON** (`anyOf` из списка и модели, например `string[] | ScopesChange`): вариант выбирается по виду значения, в TypeScript и Python это объединение типов, в Go и C# — тип с отдельным полем на каждый вариант, в Kotlin — sealed-интерфейс, в Swift — enum
- **Разворачивание тела запроса** для обёрток с одним полем
- **Ответ с одним объектом** `{ data: T }` метод возвращает как `T`, а ответ `{ data: T, meta }` возвращает целиком вместе с `meta`, как ответ списка
- **Поддержка multipart-загрузки**
- **Аннотации `@deprecated`** из спецификации
- **Конвертация snake/camel case** для идиоматичных имён полей

## Структура вывода

| Язык | Файлы |
| --- | --- |
| TypeScript | `types.ts`, `client.ts`, `utils.ts` |
| Python | `models.py`, `client.py`, `utils.py`, `__init__.py` |
| Go | `types.go`, `client.go`, `utils.go` |
| Kotlin | `Models.kt`, `Client.kt` |
| Swift | `Models.swift`, `Client.swift`, `Utils.swift` |
| C# | `Models.cs`, `Client.cs`, `Utils.cs` |

## Тестирование

```bash
bun test
```

Snapshot-тесты сравнивают сгенерированный код с зафиксированными образцами в `tests/*/snapshots/`.

Для обновления snapshot'ов после изменения генераторов:

```bash
npm run regen-snapshots
```

Команда вызывает верхнеуровневый `scripts/regen-generator-snapshots.ts`, поэтому не нужно использовать ad-hoc `bun -e` команды или старые `bin/` / `tests/` helper-скрипты напрямую.

Для AI-агентов это считается массовой перезаписью snapshot'ов: агент должен попросить пользователя запустить команду самостоятельно, а не выполнять её сам.
