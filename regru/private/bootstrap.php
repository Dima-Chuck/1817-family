<?php
declare(strict_types=1);

final class AlbumRequestError extends RuntimeException
{
    public function __construct(public readonly int $status, string $message)
    {
        parent::__construct($message);
    }
}

function album_config(): array
{
    static $config;
    if ($config === null) {
        $documentRoot = !empty($_SERVER['DOCUMENT_ROOT']) ? realpath($_SERVER['DOCUMENT_ROOT']) : false;
        if ($documentRoot && (__DIR__ === $documentRoot || str_starts_with(__DIR__, $documentRoot . DIRECTORY_SEPARATOR))) {
            throw new RuntimeException('The private directory must be outside the web root.');
        }
        if (!is_file(__DIR__ . '/config.php')) {
            throw new RuntimeException('Album configuration is missing.');
        }
        $config = require __DIR__ . '/config.php';
    }
    return $config;
}

function album_database(): PDO
{
    static $db;
    if ($db === null) {
        $config = album_config();
        $db = new PDO($config['dsn'], $config['db_username'], $config['db_password'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
    }
    return $db;
}

function album_no_store(): void
{
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
}

function album_session(): void
{
    $config = album_config();
    $path = rtrim(dirname(dirname($_SERVER['SCRIPT_NAME'] ?? '/api/album.php')), '/') . '/';
    session_name('ALBUM1817');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => $path,
        'secure' => $config['cookie_secure'] ?? true,
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
    if (!session_start(['use_strict_mode' => 1, 'use_only_cookies' => 1, 'cache_limiter' => ''])) {
        throw new RuntimeException('An album session could not be started.');
    }
    if (isset($_SESSION['user']) && time() - ($_SESSION['last_seen'] ?? 0) > 43200) {
        album_clear_session();
    }
}

function album_csrf(): string
{
    return $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
}

function album_require_csrf(): void
{
    $token = $_POST['csrf'] ?? null;
    if (!is_string($token) || !hash_equals(album_csrf(), $token)) {
        throw new AlbumRequestError(403, 'Страница устарела. Обновите её и попробуйте снова.');
    }
}

function album_clear_session(): void
{
    $_SESSION = [];
    session_regenerate_id(true);
}

function album_user(PDO $db): ?array
{
    if (!isset($_SESSION['user'])) {
        return null;
    }
    $query = $db->prepare('SELECT id, username, role, enabled, session_version FROM album_users WHERE id = ?');
    $query->execute([$_SESSION['user']]);
    $user = $query->fetch();
    if (!$user || !$user['enabled'] || (int) $user['session_version'] !== ($_SESSION['version'] ?? null)) {
        album_clear_session();
        return null;
    }
    $_SESSION['last_seen'] = time();
    return $user;
}

function album_username(mixed $value): string
{
    if (!is_string($value) || !preg_match('/\A[a-z0-9._-]{3,48}\z/i', trim($value))) {
        throw new AlbumRequestError(400, 'Имя пользователя должно содержать от 3 до 48 латинских букв, цифр или знаков . _ -.');
    }
    return strtolower(trim($value));
}

function album_password(mixed $value): string
{
    if (!is_string($value) || strlen($value) > 72 || str_contains($value, "\0") || !preg_match('/\A.{10,}\z/us', $value)) {
        throw new AlbumRequestError(400, 'Пароль должен содержать не менее 10 символов и занимать до 72 байт.');
    }
    return $value;
}

function album_seed_admin(PDO $db): void
{
    if ($db->query("SELECT 1 FROM album_users WHERE role = 'admin' LIMIT 1")->fetchColumn()) {
        return;
    }
    $admin = album_config()['initial_admin'] ?? [];
    $hash = $admin['password_hash'] ?? '';
    if (!is_string($hash) || password_get_info($hash)['algo'] === null) {
        throw new RuntimeException('Configure an initial administrator password hash.');
    }
    $query = $db->prepare("INSERT IGNORE INTO album_users (username, password_hash, role) VALUES (?, ?, 'admin')");
    $query->execute([album_username($admin['username'] ?? null), $hash]);
}

function album_login(PDO $db, mixed $username, mixed $password): array
{
    album_seed_admin($db);
    $client = hash('sha256', $_SERVER['REMOTE_ADDR'] ?? 'unknown');
    $now = time();
    $attempt = $db->prepare('INSERT INTO album_login_attempts (client, attempts, expires) VALUES (?, 1, ?) '
        . 'ON DUPLICATE KEY UPDATE attempts = IF(expires <= ?, 1, LEAST(attempts + 1, 65535)), expires = IF(expires <= ?, ?, expires)');
    $attempt->execute([$client, $now + 900, $now, $now, $now + 900]);
    $counter = $db->prepare('SELECT attempts FROM album_login_attempts WHERE client = ?');
    $counter->execute([$client]);
    if ((int) $counter->fetchColumn() > 12) {
        throw new AlbumRequestError(429, 'Слишком много попыток входа. Попробуйте через 15 минут.');
    }
    if (random_int(1, 64) === 1) {
        $cleanup = $db->prepare('DELETE FROM album_login_attempts WHERE expires <= ?');
        $cleanup->execute([$now]);
    }

    $name = is_string($username) && preg_match('/\A[a-z0-9._-]{3,48}\z/i', trim($username)) ? strtolower(trim($username)) : '';
    $query = $db->prepare('SELECT * FROM album_users WHERE username = ?');
    $query->execute([$name]);
    $user = $query->fetch();
    $dummyHash = '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2uheWG/igi.';
    $password = is_string($password) && strlen($password) <= 1024 ? $password : '';
    $verified = password_verify($password, $user['password_hash'] ?? $dummyHash);
    if (!$verified || !$user || !$user['enabled']) {
        throw new AlbumRequestError(401, 'Не удалось войти. Проверьте имя пользователя и пароль.');
    }

    $clear = $db->prepare('DELETE FROM album_login_attempts WHERE client = ?');
    $clear->execute([$client]);
    album_clear_session();
    $_SESSION['user'] = (int) $user['id'];
    $_SESSION['version'] = (int) $user['session_version'];
    $_SESSION['last_seen'] = $now;
    return $user;
}

function album_log_error(Throwable $error): void
{
    error_log('Family album: ' . get_class($error) . ' (' . $error->getCode() . ') at ' . basename($error->getFile()) . ':' . $error->getLine());
}
