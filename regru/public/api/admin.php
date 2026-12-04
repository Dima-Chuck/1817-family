<?php
declare(strict_types=1);

ini_set('display_errors', '0');
require (getenv('ALBUM_PRIVATE_DIR') ?: dirname(__DIR__, 2) . '/private') . '/bootstrap.php';

album_no_store();
header('Content-Type: text/html; charset=utf-8');
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
header('Referrer-Policy: no-referrer');

function escape(string|int $value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function editor_update(PDO $db, string $action): void
{
    $username = album_username($_POST['username'] ?? null);
    try {
        if ($action === 'create') {
            $password = password_hash(album_password($_POST['password'] ?? null), PASSWORD_DEFAULT);
            $query = $db->prepare("INSERT INTO album_users (username, password_hash, role) VALUES (?, ?, 'editor')");
            $query->execute([$username, $password]);
            $_SESSION['admin_notice'] = 'Редактор добавлен.';
            return;
        }

        $id = filter_var($_POST['id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        if (!$id) {
            throw new AlbumRequestError(400, 'Редактор не найден.');
        }
        $enabled = isset($_POST['enabled']) ? 1 : 0;
        $password = $_POST['password'] ?? '';
        $params = [$username, $enabled];
        $passwordChange = '';
        if ($password !== '') {
            $passwordChange = ', password_hash = ?';
            $params[] = password_hash(album_password($password), PASSWORD_DEFAULT);
        }
        $params[] = $id;
        $query = $db->prepare("UPDATE album_users SET username = ?, enabled = ?, session_version = session_version + 1"
            . $passwordChange . " WHERE id = ? AND role = 'editor'");
        $query->execute($params);
        if (!$query->rowCount()) {
            throw new AlbumRequestError(404, 'Редактор не найден.');
        }
        $_SESSION['admin_notice'] = 'Настройки редактора сохранены.';
    } catch (PDOException $error) {
        if ((int) ($error->errorInfo[1] ?? 0) === 1062) {
            throw new AlbumRequestError(409, 'Такое имя пользователя уже занято.');
        }
        throw $error;
    }
}

$user = null;
$editors = [];
$notice = '';
$errorMessage = '';
$csrf = '';
try {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if ($method !== 'GET' && $method !== 'POST') {
        header('Allow: GET, POST');
        throw new AlbumRequestError(405, 'Запрос не поддерживается.');
    }
    album_session();
    $db = album_database();
    $user = album_user($db);
    $csrf = album_csrf();
    if ($user && $user['role'] === 'admin') {
        $editors = $db->query("SELECT id, username, enabled FROM album_users WHERE role = 'editor' ORDER BY username")->fetchAll();
    }
    if ($method === 'POST') {
        album_require_csrf();
        $action = $_POST['action'] ?? '';
        if ($action === 'login') {
            album_login($db, $_POST['username'] ?? null, $_POST['password'] ?? null);
        } elseif ($action === 'logout') {
            album_clear_session();
            header('Location: ../', true, 303);
            exit;
        } else {
            if (($user['role'] ?? null) !== 'admin') {
                throw new AlbumRequestError(403, 'Управлять редакторами может администратор.');
            }
            if (!in_array($action, ['create', 'update'], true)) {
                throw new AlbumRequestError(400, 'Неизвестное действие.');
            }
            editor_update($db, $action);
        }
        header('Location: admin.php', true, 303);
        exit;
    }
    if ($user && $user['role'] !== 'admin') {
        throw new AlbumRequestError(403, 'Управлять редакторами может администратор.');
    }
    $notice = $_SESSION['admin_notice'] ?? '';
    unset($_SESSION['admin_notice']);
} catch (AlbumRequestError $error) {
    http_response_code($error->status);
    $errorMessage = $error->getMessage();
} catch (Throwable $error) {
    album_log_error($error);
    http_response_code(500);
    $errorMessage = 'Не удалось открыть панель. Проверьте настройки сервера.';
}
?>
<!doctype html>
<html lang="ru">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Редакторы альбома «18:17»</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; background: #f9f1e8; color: #38261f; font: 1rem/1.5 system-ui, sans-serif; }
  main { width: min(100% - 2rem, 43rem); margin: 2rem auto 4rem; }
  h1, h2 { font-family: Georgia, serif; line-height: 1.15; }
  h1 { font-size: clamp(2.2rem, 8vw, 3.5rem); margin: 1.3rem 0 1.7rem; }
  h2 { margin: 0; }
  a { color: #8d452f; }
  label { display: grid; gap: .25rem; }
  input, button { font: inherit; }
  input:not([type=checkbox]) { min-width: 0; width: 100%; padding: .55rem; background: #fffdf9; border: 1px solid #aa8c7c; border-radius: .25rem; }
  button { justify-self: start; padding: .5rem 1rem; border: 1px solid #7d4532; border-radius: 2rem; background: #8d452f; color: #fff; cursor: pointer; }
  .panel { display: grid; gap: .8rem; margin-block: 1rem; padding: 1.2rem; background: #fffbf6; border: 1px solid #e6d3c4; border-radius: .5rem; }
  .check { display: flex; align-items: center; gap: .4rem; }
  .status { padding: .6rem; background: #efe5d8; }
  .error { color: #862c25; }
</style>
<main>
  <a href="../">К альбому</a>
  <h1>Редакторы альбома</h1>
  <?php if ($errorMessage !== ''): ?>
    <p class="status error" role="alert"><?= escape($errorMessage) ?></p>
  <?php elseif ($notice !== ''): ?>
    <p class="status" role="status"><?= escape($notice) ?></p>
  <?php endif; ?>

  <?php if (!$user && $csrf !== ''): ?>
    <form class="panel" method="post">
      <input type="hidden" name="action" value="login">
      <input type="hidden" name="csrf" value="<?= escape($csrf) ?>">
      <label>Имя администратора <input name="username" autocomplete="username" required maxlength="48"></label>
      <label>Пароль <input name="password" type="password" autocomplete="current-password" required></label>
      <button>Войти</button>
    </form>
  <?php elseif (($user['role'] ?? null) === 'admin'): ?>
    <form class="panel" method="post">
      <h2>Добавить редактора</h2>
      <input type="hidden" name="action" value="create">
      <input type="hidden" name="csrf" value="<?= escape($csrf) ?>">
      <label>Имя пользователя <input name="username" required minlength="3" maxlength="48" pattern="[A-Za-z0-9._\-]{3,48}" autocomplete="off"></label>
      <label>Пароль <input name="password" type="password" required minlength="10" maxlength="72" autocomplete="new-password"></label>
      <button>Добавить</button>
    </form>

    <?php foreach ($editors as $editor): ?>
      <form class="panel" method="post">
        <h2><?= escape($editor['username']) ?></h2>
        <input type="hidden" name="action" value="update">
        <input type="hidden" name="id" value="<?= escape($editor['id']) ?>">
        <input type="hidden" name="csrf" value="<?= escape($csrf) ?>">
        <label>Имя пользователя <input name="username" value="<?= escape($editor['username']) ?>" required minlength="3" maxlength="48" pattern="[A-Za-z0-9._\-]{3,48}" autocomplete="off"></label>
        <label>Новый пароль <input name="password" type="password" minlength="10" maxlength="72" autocomplete="new-password"></label>
        <label class="check"><input type="checkbox" name="enabled" value="1" <?= $editor['enabled'] ? 'checked' : '' ?>> Может редактировать альбом</label>
        <button>Сохранить</button>
      </form>
    <?php endforeach; ?>
  <?php endif; ?>

  <?php if ($user): ?>
    <form method="post">
      <input type="hidden" name="action" value="logout">
      <input type="hidden" name="csrf" value="<?= escape($csrf) ?>">
      <button>Выйти</button>
    </form>
  <?php endif; ?>
</main>
</html>
