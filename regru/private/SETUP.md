# Семейный альбом на хостинге Рег.ру

Для одного альбома подойдёт **Хост-А** с панелью ispmanager, PHP и MySQL. При проверке тарифа цена начиналась от 214 ₽ в месяц. Сверьте цену и период оплаты при заказе. [Тарифы Рег.ру](https://www.reg.ru/hosting/) · [Выбор тарифа](https://help.reg.ru/support/hosting/zakaz-hostinga-rabota-s-uslugoy/sovety-po-vyboru-tarifa-hostinga)

## Первая установка

1. Откройте **Личный кабинет → Хостинг → Панель управления**. В ispmanager откройте **Сайты**, выберите домен и посмотрите путь к корневому каталогу. Привяжите домен к хостингу, включите HTTPS и выберите для сайта PHP 8.2 или новее с модулем `pdo_mysql`. [Привязка домена](https://help.reg.ru/support/hosting/privyazka-domena-k-hostingu/kak-privyazat-domen-k-hostingu) · [Настройка версии PHP](https://help.reg.ru/support/hosting/php-asp-net-i-skripty/kak-smenit-versiyu-php-na-hostinge)
2. Распакуйте архив на компьютере. Через **Менеджер файлов** в ispmanager или по SFTP загрузите **содержимое** папки `public` в корневой каталог домена. Рядом с этим каталогом поместите папку `private`. Например, если корень сайта — `www/example.ru`, путь к настройкам будет `www/private/config.php`. Если `private` хранится в другом месте, задайте в окружении PHP переменную `ALBUM_PRIVATE_DIR` с абсолютным путём к этой папке. Проверьте, что `private` находится за пределами всех доступных из Интернета каталогов и что PHP может в неё писать. [Размещение файлов на Рег.ру](https://help.reg.ru/support/hosting/razmeshcheniye-sayta-otobrazheniye-v-brauzere/kak-razmestit-gotovyy-sayt-v-internete)
3. В ispmanager откройте **Базы данных → Создать**. Создайте базу MySQL и пользователя с доступом на чтение и запись. В phpMyAdmin выберите эту базу и через вкладку **Импорт** загрузите `private/schema.sql`. Используйте полные имена базы и пользователя с префиксом, который показывает панель. [Работа с MySQL в ispmanager](https://help.reg.ru/support/hosting/bazy-dannykh/osnovy-raboty-s-mysql)
4. Скопируйте `private/config.example.php` в `private/config.php`. Укажите адрес сервера и имя базы в `dsn`, заполните `db_username` и `db_password`. По умолчанию фото будут храниться в `private/photos`. Оставьте `cookie_secure` включённым для сайта с HTTPS. Значение `false` подходит для локальной проверки по HTTP. Храните реальные настройки на хостинге вне корня сайта и репозитория.
5. Задайте логин и хеш пароля администратора в `initial_admin`. По SSH запустите команду ниже в Bash. Она не показывает вводимый пароль и выводит только хеш. Если `php -v` показывает другую версию, используйте путь к PHP CLI версии 8.2 или новее. [Подключение по SSH на Рег.ру](https://help.reg.ru/support/hosting/dostupy-i-podklyucheniye-panel-upravleniya-ftp-ssh/rabota-po-ssh-na-virtualnom-hostinge)

   ```bash
   read -rs -p 'Пароль администратора ' album_password_input
   printf '\n'
   printf '%s' "$album_password_input" | php -r '$password = stream_get_contents(STDIN); if (strlen($password) < 10 || strlen($password) > 72) { fwrite(STDERR, "Use 10–72 bytes\n"); exit(1); } echo password_hash($password, PASSWORD_DEFAULT), PHP_EOL;'
   unset album_password_input
   ```

6. Откройте `https://<ваш-домен>/api/admin.php` и войдите. Первый вход создаёт администратора из настроек, если в базе ещё нет аккаунта администратора. В этой панели можно добавлять редакторов, менять их логины и пароли и отключать доступ. Пустое поле нового пароля сохраняет текущий пароль.
7. Откройте альбом в одном браузере как редактор и загрузите фото. В другом браузере откройте сайт как гость и проверьте, что фото видно в разделе и в «Наших моментах».

Сам сайт принимает JPEG, PNG, GIF, WebP и AVIF. В настройках по умолчанию один файл может занимать до 20 МиБ и содержать до 60 мегапикселей. Если хостинг отклоняет большую партию, проверьте параметры PHP `upload_max_filesize`, `post_max_size` и `max_file_uploads`. `post_max_size` ограничивает общий размер запроса. [Параметры PHP на Рег.ру](https://help.reg.ru/support/hosting/php-asp-net-i-skripty/kak-izmenit-parametry-php)

## Обновление сайта

Из корня репозитория соберите свежий архив. Укажите абсолютный путь к файлу в существующей папке.

```bash
python3 regru/package.py --output /absolute/file.zip
```

Перед обновлением сохраните копию MySQL, `private/config.php` и каталога с загруженными фото. Затем замените изменившиеся файлы из `public` и, если обновился серверный код, соответствующие файлы `private/bootstrap.php` и `private/album-data.php`. При обычном обновлении используйте существующую базу данных, действующий `private/config.php` и текущий каталог с фото. Импорт `schema.sql` нужен при установке в новую базу.
