<?php
declare(strict_types=1);

ini_set('display_errors', '0');
require (getenv('ALBUM_PRIVATE_DIR') ?: dirname(__DIR__, 2) . '/private') . '/bootstrap.php';
require (getenv('ALBUM_PRIVATE_DIR') ?: dirname(__DIR__, 2) . '/private') . '/album-data.php';

header('X-Content-Type-Options: nosniff');
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method !== 'GET' && $method !== 'HEAD') {
    header('Allow: GET, HEAD');
    http_response_code(405);
    exit;
}

try {
    $id = album_record_id($_GET['id'] ?? null);
    $query = album_database()->prepare('SELECT file_token, media_type FROM album_records WHERE id = ? AND file_token IS NOT NULL');
    $query->execute([$id]);
    $image = $query->fetch();
    if (!$image) {
        http_response_code(404);
        exit;
    }
    $file = @fopen(album_image_path($image['file_token']), 'rb');
    if ($file === false) {
        http_response_code(404);
        exit;
    }
    $metadata = fstat($file);
    $tag = '"' . $image['file_token'] . '"';
    header('Cache-Control: private, max-age=0, must-revalidate');
    header('ETag: ' . $tag);
    if (($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $tag) {
        fclose($file);
        http_response_code(304);
        exit;
    }
    header('Content-Type: ' . $image['media_type']);
    header('Content-Length: ' . $metadata['size']);
    if ($method === 'GET') {
        fpassthru($file);
    }
    fclose($file);
} catch (AlbumRequestError) {
    http_response_code(404);
} catch (Throwable $error) {
    album_log_error($error);
    http_response_code(500);
}
