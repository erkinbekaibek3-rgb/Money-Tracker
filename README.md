# Coinkeeper — Money Tracker

Лёгкий клиентский трекер расходов/доходов.

Запуск локально

1. Откройте папку `c:\Coinkeeper`.
2. Запустите локальный HTTP-сервер (рекомендуется):

```powershell
cd c:\Coinkeeper
python -m http.server 5500
# затем откройте http://localhost:5500
```

3. В браузере проверяйте консоль (F12) на наличие ошибок.

Особенности

- Хранение транзакций в `localStorage`.
- Каждой транзакции добавляется `timestamp`.
- Простой клиентский прогноз (линейная регрессия по суммам по месяцам).

Новые возможности

- Вкладки: `Overview`, `Charts`, `Settings`.
- Диаграмма расходов (pie) и график динамики по месяцам (line) во вкладке `Charts`.
- Клиентский прогноз обновлён: Holt (двойное экспоненциальное сглаживание). В `Settings` можно включить продвинутый режим прогноза.

Деплой на GitHub Pages

1. Инициализируйте git и залейте в ваш репозиторий (если ещё не сделали):

```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/yourname/yourrepo.git
git push -u origin main
```

2. На GitHub: Settings → Pages → Source → выберите `main` (root) и сохраните.

Netlify (рекомендуемый — простой drag & drop или подключение репозитория)

- Вариант A — Drag & Drop (без Git):
	1. Откройте https://app.netlify.com/drop
	2. Перетащите всю папку `c:\Coinkeeper` в область загрузки (или ZIP с содержимым). Это развернёт сайт мгновенно.

- Вариант B — Подключить репозиторий (CI/CD):
	1. Создайте репозиторий на GitHub и запушьте код (см. выше).
	2. В Netlify нажмите "New site from Git" → соедините с GitHub → выберите репозиторий.
	3. В настройках сборки укажите `Build command` — пусто, `Publish directory` — `/` (root) или оставьте `.`.
	4. Deploy — Netlify автоматически соберёт и опубликует сайт.

Vercel (ещё один простой вариант)

1. Установите Vercel CLI или используйте веб-интерфейс на https://vercel.com.
2. Через веб: "New Project" → импортируйте репозиторий с GitHub и нажмите Deploy.
3. Через CLI (после установки `npm i -g vercel`):

```bash
cd c:\Coinkeeper
vercel login
vercel --prod
```

Файлы конфигурации

- `netlify.toml` — добавлен в корень для быстрой конфигурации Netlify.
- `vercel.json` — добавлен для корректной работы на Vercel.

Если хотите, могу выполнить push в ваш GitHub-репозиторий и/или завершить настройку Netlify/Vercel (для этого нужен URL репозитория и права push или доступ к аккаунту). В противном случае следуйте шагам выше — это займёт 2–3 минуты.
