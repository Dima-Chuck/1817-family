<?php
declare(strict_types=1);

ini_set('display_errors', '0');
require (getenv('ALBUM_PRIVATE_DIR') ?: dirname(__DIR__, 2) . '/private') . '/bootstrap.php';
require (getenv('ALBUM_PRIVATE_DIR') ?: dirname(__DIR__, 2) . '/private') . '/album-data.php';

album_no_store();
header('Content-Type: application/json; charset=utf-8');

try {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if ($method !== 'GET' && $method !== 'POST') {
        header('Allow: GET, POST');
        throw new AlbumRequestError(405, 'Запрос не поддерживается.');
    }
    album_session();
    $db = album_database();
    $user = album_user($db);

    if ($method === 'POST') {
        if (!$_POST && (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) {
            throw new AlbumRequestError(413, 'Запрос слишком большой. Разделите фотографии на несколько загрузок.');
        }
        album_require_csrf();
        switch ($_POST['action'] ?? '') {
            case 'login':
                $user = album_login($db, $_POST['username'] ?? null, $_POST['password'] ?? null);
                break;
            case 'logout':
                album_clear_session();
                $user = null;
                break;
            case 'update':
                if (!$user) {
                    throw new AlbumRequestError(401, 'Войдите, чтобы редактировать альбом.');
                }
                album_update($db, $user);
                break;
            default:
                throw new AlbumRequestError(400, 'Неизвестное действие.');
        }
    }

    echo json_encode(album_state($db, $user), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
} catch (AlbumRequestError $error) {
    http_response_code($error->status);
    echo json_encode(['error' => $error->getMessage()], JSON_UNESCAPED_UNICODE);
} catch (Throwable $error) {
    album_log_error($error);
    http_response_code(500);
    echo json_encode(['error' => 'Не удалось открыть серверную часть альбома. Попробуйте позже.'], JSON_UNESCAPED_UNICODE);
}
