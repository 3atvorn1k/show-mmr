# Show MMR

[English](#english) | [Русский](#русский)

## English

Show MMR is a Dota 2 mod for [Minify](https://github.com/dota2modmanager/dota2-mod-manager) that records your ranked MMR after every match, shows the MMR value and change next to each ranked game in your match history and on the last-match badge, and adds an **MMR** tab to your profile with detailed statistics for your recent games.

### Features

- Records ranked MMR after each match, separately for every Steam account.
- Shows MMR and MMR change in the profile match history and on the last-match badge.
- Adds an **MMR** tab beside Dota's native profile tabs:
  - summary for the newest 100 saved ranked matches: total MMR change, MMR gained and lost, wins and losses, and today's result;
  - MMR trend chart with hover details (date, hero, change, MMR); clicking a point opens match details when Dota exposes a valid match ID;
  - matches grouped by local day with daily totals, collapsible day headers, and clickable rows that open Dota match details;
  - current streak, best win streak, worst loss streak, highest and lowest MMR;
  - MMR by hero, plus how many matches have a known hero.
- Stores up to 600 ranked results per account in Dota's local key-binding storage (controller slot 3). The MMR tab always calculates statistics from the newest 100 matches.
- Dark theme using Dota's Radiance font.
- MMR tab and its settings are localized for every Dota 2 language; hero names stay Dota's native names.
- Leaves normal match history rows unchanged when no saved MMR data exists for them.

### Requirements

- Dota 2 with Dota 2 Workshop Tools installed (Minify compiles the Panorama files with them).
- Minify 2.0.0 or newer; this version is built for Minify 2.0.2.
- Show MMR enabled in Minify, patched, and Dota launched through Minify (see [Installation](#installation)).
- To record MMR, play ranked matches; after a match the mod briefly opens your match history while you are idle on the dashboard. The first match on a new account only sets the starting baseline.

### Warnings

- This mod modifies Dota UI files through Minify and includes Lua and Panorama scripts that hook game screens and events. Use at your own risk; not affiliated with Valve.
- The mod only records and displays MMR without changing it. Data stays local in Dota's key-binding settings (`JOY1`-`JOY32`, controller slot 3); no network requests. Reset statistics in Settings > Show MMR.
- May conflict with other mods that change the same UI files. Valve can change the dashboard at any time; if MMR cannot be read, the normal UI is left alone.

### Installation

1. Copy the `show-mmr` mod folder into Minify's `mods` directory.
2. Close Dota 2, open Minify, enable **Show MMR**, and click **Patch**.
3. Start Dota 2 with Minify's launch options.

When updating, replace the entire `show-mmr` folder and patch again. Saved MMR history lives in Dota's account bindings and is kept across mod updates.

### Usage

Play ranked matches as usual. While you are idle on the dashboard after a match, the mod briefly opens your profile match history, reads the new MMR, and saves the result. The profile is not opened while matchmaking or by switching menu tabs. On a new account, the first capture only sets the starting baseline; results are recorded from the next ranked match onward.

Open your profile and select the **MMR** tab to see your statistics. Use **Settings > Show MMR** to check the account, storage, baseline, pending match, recording state, saved history, last result, and the last 24 hours. It also provides:

- **Refresh from history**: check for a new result now.
- **Start new baseline**: available when a conflict or an unexplained MMR change has paused recording; clears the pause and keeps your history.
- **Reset statistics**: click once to arm the button, then click again to confirm (arming expires after five seconds); clears saved MMR history for the account and empties the MMR tab. Settings and the current baseline stay, so the next ranked match records normally.
- **Show MMR in match results** and **Record results automatically (briefly opens your match history)**: saved separately per account.

If MMR cannot be read, the normal Dota UI is left unchanged.

### Where data is stored

History and settings are stored locally in Dota's controller slot 3 key-binding file, per account:

```text
C:\Program Files (x86)\Steam\userdata\<steam_user_id>\570\local\cfg\user_keys_0_slot3.vcfg
```

The mod uses `JOY1`-`JOY30` for history pages (up to 600 records), `JOY31` for settings, and `JOY32` for the account marker and pending baseline. It does not upload data or make network requests.

### Troubleshooting

- **Nothing shows in match history:** make sure Show MMR is enabled in Minify and patch again. Rows without saved MMR data keep Dota's normal display.
- **Recording is paused:** use **Start new baseline** in Settings > Show MMR. Your existing history is kept.
- **Logs:** launch Dota with `-condebug` and search `console.log` for `[ShowMMR]`.
- **Remove saved mod data:** `tools/clear_show_mmr_data.ps1` backs up and removes the mod's saved binding values. It supports `-WhatIf` and is never needed for install or upgrade.
- **Optional diagnostics:** `tools/install_dev_log_collector.ps1` installs a separate local log collector for debugging; see [docs/dev-logs.md](docs/dev-logs.md). The mod does not depend on it.

### Development

See [docs/how-it-works.md](docs/how-it-works.md) for capture, storage, and interface details, and [docs/development.md](docs/development.md) for the test workflow.

```text
node tests/panorama.js
python -m pip install lupa defusedxml
python -B tests/flow.py
python -B tests/storage.py
python -B tests/settings.py
python -B tests/dev_logs.py
```

The tests use mocked UI APIs and do not launch Dota or modify real bindings.

### Repository layout

Minify expects the root files and the `files/` and `files_uncompiled/` trees in their current places; keep them there when copying the mod folder.

| Path | Description |
| --- | --- |
| `docs/` | Project documentation: `how-it-works.md` (capture, storage, and interface design), `development.md` (test workflow), `dev-logs.md` (optional log collector), and `open-questions.md` (live-test notes and open questions). |
| `files/scripts/` | Game files copied into Dota unchanged: `custom_net_tables.txt` declares the mod's net tables, and `vscripts/core/coreinit.lua` contains the Lua storage, capture, and reconciliation logic. |
| `files_uncompiled/panorama/scripts/` | Panorama JavaScript sources compiled by Minify: dashboard capture and the last-match badge (`base`, `last_match`), profile scanning and the MMR tab (`profile`, `profile_days`, `profile_nav`, `profile_tab`), settings (`settings`), and read-only diagnostics (`match_probe`, `battle_stats`). |
| `resources/` | Build resources used by `script_after_decompile.py`: `menu.xml` defines the Settings > Show MMR section, and `strings.json` contains translations for all Dota 2 languages. |
| `tests/` | Local regression tests: `panorama.js` checks Panorama scripts with mocked UI APIs, `storage.py` and `flow.py` check Lua storage and the Panorama-to-Lua flow, `settings.py` checks the Minify hook and localization, `dev_logs.py` checks the optional log collector, and `cleanup.ps1` checks the cleanup script without running it. |
| `tools/` | Optional helper scripts: `clear_show_mmr_data.ps1` backs up and removes saved mod bindings, and `collect_dev_logs.py` with `install_dev_log_collector.ps1` installs the separate diagnostic log collector. |
| `.gitignore` | Git ignore rules for Python caches and OS metadata. |
| `LICENSE` | MIT license text. |
| `README.md` | English and Russian documentation for users and developers. |
| `manifest.json` | Minify mod manifest: load order, minimum Minify version, conflicts, and settings metadata. |
| `notes.md` | Multilingual mod description shown in Minify. |
| `script.py` | Minify pre-build hook that writes the detected Steam installation path to `scripts/show_mmr_paths.txt`. |
| `script_after_decompile.py` | Minify hook that adds the localized Show MMR settings section and the profile MMR tab to Dota's decompiled layouts. |
| `xml.json` | Minify XML patch rules that attach the mod's scripts, bootstrap panels, and onload hooks to Dota layout files. |

### Credits and license

- Original ShowMMR mod by [AveYo](https://github.com/AveYo/ShowMMR).
- Minify-native base by [klimovich008](https://github.com/klimovich008/show-mmr-minify).
- License: MIT, see [LICENSE](LICENSE).

## Русский

Show MMR — мод для Dota 2 под [Minify](https://github.com/dota2modmanager/dota2-mod-manager), который записывает рейтинговый MMR после каждого матча, показывает MMR и его изменение рядом с каждой рейтинговой игрой в истории матчей и на значке последнего матча, а также добавляет в профиль вкладку **MMR** с подробной статистикой последних игр.

### Возможности

- Записывает рейтинговый MMR после каждого матча отдельно для каждого аккаунта Steam.
- Показывает MMR и его изменение в истории матчей профиля и на значке последнего матча.
- Добавляет вкладку **MMR** рядом со стандартными вкладками профиля Dota:
  - сводка по 100 последним сохранённым рейтинговым матчам: общее изменение MMR, полученный и потерянный MMR, победы и поражения, результат за сегодня;
  - график изменения MMR с подробностями при наведении (дата, герой, изменение, MMR); клик по точке открывает детали матча, если Dota передаёт корректный ID матча;
  - матчи, сгруппированные по локальным дням, с итогом за день, сворачиваемыми заголовками дней и кликабельными строками, открывающими детали матча в Dota;
  - текущая серия, лучшая серия побед, худшая серия поражений, максимальный и минимальный MMR;
  - MMR по героям и покрытие — сколько матчей имеют известного героя.
- Хранит до 600 рейтинговых результатов на аккаунт в локальных привязках клавиш Dota (слот геймпада 3). Вкладка MMR всегда считает статистику по 100 последним матчам.
- Тёмное оформление и шрифт Dota Radiance.
- Вкладка MMR и её настройки переведены на все языки Dota 2; имена героев остаются штатными именами Dota.
- Не изменяет обычные строки истории матчей, для которых нет сохранённых данных MMR.

### Требования

- Dota 2 с установленными Dota 2 Workshop Tools (Minify компилирует с их помощью файлы Panorama).
- Minify 2.0.0 или новее; эта версия собрана для Minify 2.0.2.
- Show MMR включён и пропатчен в Minify, а Dota запускается через Minify (см. [Установка](#установка)).
- Для записи MMR нужно играть рейтинговые матчи; после матча мод ненадолго открывает историю матчей, когда вы бездействуете в главном меню. Первый матч на новом аккаунте только задаёт начальную точку отсчёта.

### Предупреждения

- Мод изменяет файлы интерфейса Dota через Minify и содержит Lua- и Panorama-скрипты, которые подключаются к экранам и событиям игры (хуки). Используйте на свой страх и риск; мод не связан с Valve.
- Мод только записывает и показывает MMR, не меняя его. Данные остаются локально в привязках клавиш Dota (`JOY1`-`JOY32`, слот геймпада 3); сетевых запросов нет. Сброс статистики — в Настройки > Show MMR.
- Может конфликтовать с другими модами, меняющими те же файлы интерфейса. Valve может изменить главное меню в любой момент; если MMR не удаётся прочитать, обычный интерфейс не меняется.

### Установка

1. Скопируй папку мода `show-mmr` в папку `mods` Minify.
2. Закрой Dota 2, открой Minify, включи **Show MMR** и нажми **Patch**.
3. Запусти Dota 2 с параметрами запуска Minify.

При обновлении заменяй папку `show-mmr` целиком и снова нажимай **Patch**. Сохранённая история MMR хранится в привязках аккаунта Dota и не теряется при обновлении мода.

### Использование

Играй рейтинговые матчи как обычно. Пока ты бездействуешь в главном меню после матча, мод ненадолго открывает историю матчей профиля, читает новый MMR и сохраняет результат. Во время поиска матча и при переключении вкладок меню профиль не открывается. На новом аккаунте первое снятие только задаёт начальную точку отсчёта; результаты записываются начиная со следующего рейтингового матча.

Открой профиль и выбери вкладку **MMR**, чтобы посмотреть статистику. В **Настройки > Show MMR** отображаются аккаунт, хранилище, начальная точка, ожидающий матч, состояние записи, сохранённая история, последний результат и данные за последние 24 часа. Там же есть:

- **Refresh from history** — проверить новый результат сейчас.
- **Start new baseline** — доступно, когда запись остановлена из-за конфликта или необъяснённого изменения MMR; снимает остановку и сохраняет историю.
- **Reset statistics** — первый клик взводит кнопку, второй подтверждает сброс (взвод снимается через пять секунд); очищает сохранённую историю MMR аккаунта и вкладку MMR. Настройки и текущая начальная точка остаются, поэтому следующий рейтинговый матч записывается как обычно.
- **Show MMR in match results** и **Record results automatically (briefly opens your match history)** — сохраняются отдельно для каждого аккаунта.

Если MMR прочитать не удаётся, стандартный интерфейс Dota остаётся без изменений.

### Где хранятся данные

История и настройки хранятся локально в файле привязок слота геймпада 3 Dota, отдельно для каждого аккаунта:

```text
C:\Program Files (x86)\Steam\userdata\<steam_user_id>\570\local\cfg\user_keys_0_slot3.vcfg
```

Мод использует `JOY1`-`JOY30` для страниц истории (до 600 записей), `JOY31` для настроек и `JOY32` для метки аккаунта и ожидающей начальной точки. Мод не загружает данные куда-либо и не делает сетевых запросов.

### Если что-то не работает

- **В истории матчей ничего не отображается:** проверь, что Show MMR включён в Minify, и нажми **Patch** ещё раз. Строки без сохранённых данных MMR остаются в обычном виде.
- **Запись остановлена:** нажми **Start new baseline** в **Настройки > Show MMR**. История при этом сохраняется.
- **Логи:** запусти Dota с параметром `-condebug` и ищи `[ShowMMR]` в `console.log`.
- **Удалить сохранённые данные мода:** `tools/clear_show_mmr_data.ps1` делает резервную копию и удаляет сохранённые значения привязок мода. Поддерживает `-WhatIf`; для установки или обновления запускать не нужно.
- **Дополнительная диагностика:** `tools/install_dev_log_collector.ps1` устанавливает отдельный локальный сборщик логов для отладки; см. [docs/dev-logs.md](docs/dev-logs.md). Мод от него не зависит.

### Разработка

О том, как работают запись, хранение и интерфейс, см. [docs/how-it-works.md](docs/how-it-works.md); о тестах — [docs/development.md](docs/development.md).

```text
node tests/panorama.js
python -m pip install lupa defusedxml
python -B tests/flow.py
python -B tests/storage.py
python -B tests/settings.py
python -B tests/dev_logs.py
```

Тесты используют имитацию API интерфейса, не запускают Dota и не изменяют реальные привязки.

### Структура репозитория

Minify ожидает корневые файлы и деревья `files/` и `files_uncompiled/` именно на этих местах; не перемещай их при копировании папки мода.

| Путь | Описание |
| --- | --- |
| `docs/` | Документация проекта: `how-it-works.md` (принцип записи, хранения и интерфейса), `development.md` (как запускать тесты), `dev-logs.md` (необязательный сборщик логов) и `open-questions.md` (заметки live-проверок и открытые вопросы). |
| `files/scripts/` | Игровые файлы, копируемые в Dota без изменений: `custom_net_tables.txt` объявляет сетевые таблицы мода, а `vscripts/core/coreinit.lua` содержит Lua-логику хранения, записи и сверки MMR. |
| `files_uncompiled/panorama/scripts/` | Исходники Panorama JavaScript, компилируемые Minify: захват на главной и значок последнего матча (`base`, `last_match`), сканирование профиля и вкладка MMR (`profile`, `profile_days`, `profile_nav`, `profile_tab`), настройки (`settings`) и read-only диагностика (`match_probe`, `battle_stats`). |
| `resources/` | Ресурсы сборки для `script_after_decompile.py`: `menu.xml` задаёт секцию «Настройки > Show MMR», а `strings.json` содержит переводы для всех языков Dota 2. |
| `tests/` | Локальные регрессионные тесты: `panorama.js` проверяет скрипты Panorama с имитацией API интерфейса, `storage.py` и `flow.py` — Lua-хранилище и цепочку Panorama-to-Lua, `settings.py` — хук Minify и локализацию, `dev_logs.py` — необязательный сборщик логов, а `cleanup.ps1` проверяет скрипт очистки без его запуска. |
| `tools/` | Дополнительные вспомогательные скрипты: `clear_show_mmr_data.ps1` делает резервную копию и удаляет сохранённые привязки мода, а `collect_dev_logs.py` и `install_dev_log_collector.ps1` устанавливают отдельный диагностический сборщик логов. |
| `.gitignore` | Правила Git для кэша Python и служебных файлов ОС. |
| `LICENSE` | Текст лицензии MIT. |
| `README.md` | Документация для пользователей и разработчиков на английском и русском языках. |
| `manifest.json` | Манифест мода Minify: порядок загрузки, минимальная версия Minify, конфликты и метаданные настроек. |
| `notes.md` | Многоязычное описание мода, показываемое в Minify. |
| `script.py` | Хук Minify перед сборкой: записывает найденный путь установки Steam в `scripts/show_mmr_paths.txt`. |
| `script_after_decompile.py` | Хук Minify после декомпиляции: добавляет локализованную секцию настроек Show MMR и вкладку MMR в профиль в декомпилированные layout-файлы Dota. |
| `xml.json` | Правила XML-патча Minify, подключающие скрипты, bootstrap-панели и onload-хуки мода к layout-файлам Dota. |

### Благодарности и лицензия

- Оригинальный мод ShowMMR — [AveYo](https://github.com/AveYo/ShowMMR).
- База для Minify — [klimovich008](https://github.com/klimovich008/show-mmr-minify).
- Лицензия: MIT, см. [LICENSE](LICENSE).
