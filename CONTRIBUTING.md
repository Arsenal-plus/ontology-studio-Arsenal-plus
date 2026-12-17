# Как предложить изменение в Онтографе

Нашли ошибку или придумали улучшение? [Посмотрите открытые обсуждения](https://github.com/Arsenal-plus/ontology-studio-Arsenal-plus/issues) или [создайте Issue](https://github.com/Arsenal-plus/ontology-studio-Arsenal-plus/issues/new?template=suggestion.md). Если правка уже готова, можно сразу открыть Pull Request (PR).

**Все обсуждения и правки публичны.** Для примеров используйте учебную модель «Закупки» или вымышленные данные. Проверьте, что в файлах, истории коммитов и скриншотах нет рабочих онтологий, персональных данных, паролей и ключей.

## Небольшая правка через браузер

Войдите в GitHub, откройте нужный файл и нажмите на карандаш **Edit this file**. Если GitHub предложит создать копию репозитория, выберите **Fork this repository**. Внесите правку, нажмите **Commit changes** и следуйте подсказкам для создания Pull Request в ветку `main` исходного репозитория.

## Изменение кода

1. [Создайте форк](https://github.com/Arsenal-plus/ontology-studio-Arsenal-plus/fork) в своём аккаунте. Для локальной работы нужны Git и Node.js 24 с npm.
2. Склонируйте свой форк, заменив `YOUR_LOGIN` на логин GitHub. Создайте ветку для правки и запустите редактор.

   ```sh
   git clone https://github.com/YOUR_LOGIN/ontology-studio-Arsenal-plus.git
   cd ontology-studio-Arsenal-plus
   git switch -c fix/entity-links
   npm ci
   npm run dev
   ```

3. Проверьте результат в браузере. Запустите `npm test` и `npm run build`. Для закрытого режима есть `npm run build:private`, для автономной версии — `npm run portable`. Если меняли чтение или запись онтологии, попробуйте сохранить и заново открыть OWL и TTL.
4. Добавьте в коммит только нужные файлы. Проверьте их через `git diff --cached`, сделайте коммит и отправьте ветку в свой форк командой `git push -u origin HEAD`.
5. На странице форка нажмите **Contribute → Open pull request**. Можно также [сравнить ветки](https://github.com/Arsenal-plus/ontology-studio-Arsenal-plus/compare) через **compare across forks**. В качестве базы выберите `Arsenal-plus/ontology-studio-Arsenal-plus` и ветку `main`, источником укажите ветку своего форка.
6. Опишите изменение и способ проверки, затем нажмите **Create pull request**. Чтобы дополнить PR после обсуждения, отправьте новые коммиты в ту же ветку.

Открытие PR не публикует изменения на сайте. Они попадут в основную версию после слияния в `main`.

## Проверка Pull Request

При открытии PR и после каждого нового коммита GitHub Actions запускает `pr-tests-and-build`. Результат виден во вкладке **Checks**. Для первого PR из форка GitHub может запросить подтверждение запуска у сопровождающего.

Чтобы повторить проверку локально на Node.js 24, выполните команды из корня проекта.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run portable
npm run build:private
```

Команда `npm run portable` проверяет типы, собирает публичную версию и создаёт автономный HTML-файл.

### Защита main для администраторов

[Правило для main](.github/rulesets/main.json) требует Pull Request и успешной проверки `pr-tests-and-build` от GitHub Actions на актуальной версии ветки. Дополнительное одобрение ревьюера не требуется. Исключений для администраторов нет.

GitHub не применяет JSON из репозитория автоматически. Для первой настройки после успешного запуска проверки откройте **Settings → Rules → Rulesets → New ruleset → Import a ruleset**, загрузите файл, выберите **Active** и сохраните. Если правило уже есть, обновите его вместо создания копии.
