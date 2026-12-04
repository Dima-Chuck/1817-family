<?php
declare(strict_types=1);

const ALBUM_GALLERIES = ['dima', 'dasha', 'nastya', 'sofia', 'together', 'moments'];

function album_record_id(mixed $value): string
{
    if (!is_string($value) || !preg_match('/\A[a-z0-9][a-z0-9:_-]{0,127}\z/', $value)) {
        throw new AlbumRequestError(400, 'Не удалось распознать идентификатор фотографии.');
    }
    return $value;
}

function album_record_list(string $field): array
{
    $value = $_POST[$field] ?? '[]';
    if (!is_string($value) || strlen($value) > 1024 * 1024) {
        throw new AlbumRequestError(400, 'Не удалось прочитать список изменений.');
    }
    try {
        $list = json_decode($value, true, 16, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        throw new AlbumRequestError(400, 'Не удалось прочитать список изменений.');
    }
    if (!is_array($list) || !array_is_list($list) || count($list) > 2000) {
        throw new AlbumRequestError(400, 'Не удалось прочитать список изменений.');
    }
    return $list;
}

function album_storage_directory(): string
{
    static $path;
    if ($path === null) {
        $directory = album_config()['storage_dir'];
        if (!is_dir($directory) && !@mkdir($directory, 0700, true) && !is_dir($directory)) {
            throw new RuntimeException('Photo storage could not be created.');
        }
        $path = realpath($directory);
        $documentRoot = !empty($_SERVER['DOCUMENT_ROOT']) ? realpath($_SERVER['DOCUMENT_ROOT']) : false;
        if (!$path || ($documentRoot && ($path === $documentRoot || str_starts_with($path, $documentRoot . DIRECTORY_SEPARATOR)))) {
            throw new RuntimeException('Photo storage must be outside the web root.');
        }
    }
    return $path;
}

function album_image_path(string $token): string
{
    if (!preg_match('/\A[0-9a-f]{48}\z/', $token)) {
        throw new RuntimeException('Invalid storage token.');
    }
    return album_storage_directory() . DIRECTORY_SEPARATOR . $token;
}

function album_fingerprint(string $path, int $size): string
{
    $forward = hash_file('fnv1a32', $path);
    $file = fopen($path, 'rb');
    if ($forward === false || $file === false) {
        throw new RuntimeException('Could not read the uploaded photo.');
    }
    $reverse = hash_init('fnv1a32');
    try {
        for ($offset = $size; $offset > 0;) {
            $length = min(65536, $offset);
            $offset -= $length;
            if (fseek($file, $offset) !== 0 || ($chunk = fread($file, $length)) === false || strlen($chunk) !== $length) {
                throw new RuntimeException('Could not read the uploaded photo.');
            }
            hash_update($reverse, strrev($chunk));
        }
    } finally {
        fclose($file);
    }
    return implode('-', [dechex($size), ltrim($forward, '0') ?: '0', ltrim(hash_final($reverse), '0') ?: '0']);
}

function album_inspect_upload(string $name, mixed $error): array
{
    if (in_array($error, [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true)) {
        throw new AlbumRequestError(413, 'Размер фотографии превышает ограничение загрузки.');
    }
    if ($error !== UPLOAD_ERR_OK || !is_uploaded_file($name)) {
        throw new AlbumRequestError(400, 'Не удалось получить фотографию.');
    }
    $size = filesize($name);
    $limit = album_config()['max_file_bytes'] ?? (20 * 1024 * 1024);
    if ($size === false || $size < 1 || $size > $limit) {
        throw new AlbumRequestError(413, 'Размер фотографии превышает ограничение загрузки.');
    }
    $image = @getimagesize($name);
    $formats = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif'];
    if (!$image || !in_array($image['mime'] ?? null, $formats, true) || !$image[0] || !$image[1] || $image[0] * $image[1] > 60000000) {
        throw new AlbumRequestError(415, 'Выберите изображение JPEG, PNG, GIF, WebP или AVIF размером до 60 мегапикселей.');
    }
    return [
        'name' => $name,
        'mime' => $image['mime'],
        'width' => $image[0],
        'height' => $image[1],
        'fingerprint' => album_fingerprint($name, $size),
    ];
}

function album_uploaded_files(): array
{
    if (!isset($_FILES['files'])) {
        return [];
    }
    $names = $_FILES['files']['tmp_name'] ?? null;
    $errors = $_FILES['files']['error'] ?? null;
    if (!is_array($names) || !is_array($errors)) {
        throw new AlbumRequestError(400, 'Не удалось прочитать фотографии из запроса.');
    }
    $uploads = [];
    foreach ($names as $id => $file) {
        if (!is_string($file)) {
            throw new AlbumRequestError(400, 'Не удалось прочитать фотографии из запроса.');
        }
        $uploads[album_record_id($id)] = album_inspect_upload($file, $errors[$id] ?? UPLOAD_ERR_NO_FILE);
    }
    return $uploads;
}

function album_normalise_record(array $incoming, ?array $upload, ?array $stored): array
{
    $id = album_record_id($incoming['id'] ?? null);
    if (array_key_exists('leadTarget', $incoming)) {
        $target = $incoming['leadTarget'];
        $content = $incoming['content'] ?? null;
        if ($upload || !is_string($target) || !preg_match('/\A(?:cover|dima|dasha|nastya|sofia|frame:[a-z0-9][a-z0-9_-]{0,79})\z/', $target)
            || $id !== 'lead:' . $target || ($content !== null && (!is_string($content) || strlen($content) > 256))) {
            throw new AlbumRequestError(400, 'Не удалось распознать назначение фотографии.');
        }
        return ['id' => $id, 'leadTarget' => $target, 'photoId' => album_record_id($incoming['photoId'] ?? null), 'content' => $content];
    }

    $key = $incoming['key'] ?? null;
    if (!in_array($key, ALBUM_GALLERIES, true)) {
        throw new AlbumRequestError(400, 'Альбом не найден.');
    }
    if (!str_starts_with($id, 'added-')) {
        if ($upload || str_contains($id, ':')) {
            throw new AlbumRequestError(400, 'Не удалось распознать изменение фотографии.');
        }
        return ['id' => $id, 'key' => $key];
    }
    if (!$upload && !$stored) {
        throw new AlbumRequestError(400, 'Для новой фотографии нужен файл.');
    }

    $width = $upload['width'] ?? $stored['width'];
    $height = $upload['height'] ?? $stored['height'];
    if ($upload && ($incoming['width'] ?? null) === $height && ($incoming['height'] ?? null) === $width) {
        [$width, $height] = [$height, $width];
    }
    $alt = $incoming['alt'] ?? 'Добавленная фотография';
    $order = $incoming['order'] ?? (int) (microtime(true) * 1000);
    if (!is_string($alt) || strlen($alt) > 600 || !is_int($order) || $order < 0 || $order > 9007199254740991) {
        throw new AlbumRequestError(400, 'Не удалось прочитать параметры фотографии.');
    }
    return [
        'id' => $id,
        'key' => $key,
        'order' => $order,
        'fingerprint' => $upload['fingerprint'] ?? $stored['fingerprint'],
        'width' => $width,
        'height' => $height,
        'alt' => $alt,
    ];
}

function album_state(PDO $db, ?array $user): array
{
    $records = [];
    foreach ($db->query('SELECT id, record_json, file_token FROM album_records ORDER BY id') as $row) {
        $record = json_decode($row['record_json'], true, 16, JSON_THROW_ON_ERROR);
        if ($row['file_token']) {
            $record['src'] = 'api/photo.php?id=' . rawurlencode($row['id']) . '&v=' . substr($row['file_token'], 0, 12);
            $record['thumb'] = $record['src'];
        }
        $records[] = $record;
    }
    return [
        'authenticated' => $user !== null,
        'username' => $user['username'] ?? null,
        'role' => $user['role'] ?? null,
        'csrf' => album_csrf(),
        'records' => $records,
    ];
}

function album_update(PDO $db, array $user): void
{
    $records = [];
    foreach (album_record_list('records') as $record) {
        $id = album_record_id(is_array($record) ? ($record['id'] ?? null) : null);
        if (array_key_exists($id, $records)) {
            throw new AlbumRequestError(400, 'Список изменений содержит повторяющиеся записи.');
        }
        $records[$id] = $record;
    }
    foreach (album_record_list('deletions') as $value) {
        $id = album_record_id($value);
        if (array_key_exists($id, $records)) {
            throw new AlbumRequestError(400, 'Список изменений содержит повторяющиеся записи.');
        }
        $records[$id] = null;
    }
    $uploads = album_uploaded_files();
    foreach ($uploads as $id => $upload) {
        if (!isset($records[$id])) {
            throw new AlbumRequestError(400, 'Не найдено назначение загруженной фотографии.');
        }
    }
    ksort($records, SORT_STRING);

    $newFiles = [];
    $retiredFiles = [];
    $db->beginTransaction();
    try {
        $account = $db->prepare('SELECT enabled, session_version FROM album_users WHERE id = ? FOR UPDATE');
        $account->execute([$user['id']]);
        $active = $account->fetch();
        if (!$active || !$active['enabled'] || (int) $active['session_version'] !== (int) $user['session_version']) {
            throw new AlbumRequestError(401, 'Войдите снова, чтобы редактировать альбом.');
        }

        $find = $db->prepare('SELECT record_json, file_token, media_type FROM album_records WHERE id = ? FOR UPDATE');
        $delete = $db->prepare('DELETE FROM album_records WHERE id = ?');
        $put = $db->prepare('INSERT INTO album_records (id, record_json, file_token, media_type) VALUES (?, ?, ?, ?) '
            . 'ON DUPLICATE KEY UPDATE record_json = VALUES(record_json), file_token = VALUES(file_token), media_type = VALUES(media_type)');
        foreach ($records as $id => $incoming) {
            $find->execute([$id]);
            $prior = $find->fetch();
            $oldToken = $prior['file_token'] ?? null;
            if ($incoming === null) {
                $delete->execute([$id]);
                if ($oldToken) {
                    $retiredFiles[] = $oldToken;
                }
                continue;
            }

            $upload = $uploads[$id] ?? null;
            $stored = $oldToken ? json_decode($prior['record_json'], true, 16, JSON_THROW_ON_ERROR) : null;
            $record = album_normalise_record($incoming, $upload, $stored);
            $token = $oldToken;
            $mediaType = $prior['media_type'] ?? null;
            if ($upload) {
                $token = bin2hex(random_bytes(24));
                $mediaType = $upload['mime'];
                if (!move_uploaded_file($upload['name'], album_image_path($token))) {
                    throw new RuntimeException('Could not store the uploaded photo.');
                }
                $newFiles[] = $token;
                if ($oldToken) {
                    $retiredFiles[] = $oldToken;
                }
            }
            $put->execute([$id, json_encode($record, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR), $token, $mediaType]);
        }
        $db->commit();
    } catch (Throwable $error) {
        if ($db->inTransaction()) {
            $db->rollBack();
        }
        foreach ($newFiles as $token) {
            @unlink(album_image_path($token));
        }
        throw $error;
    }
    foreach ($retiredFiles as $token) {
        @unlink(album_image_path($token));
    }
}
