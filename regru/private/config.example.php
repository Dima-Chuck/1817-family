<?php
declare(strict_types=1);

return [
    'dsn' => 'mysql:host=localhost;dbname=ALBUM_DATABASE;charset=utf8mb4',
    'db_username' => 'ALBUM_DATABASE_USER',
    'db_password' => 'ALBUM_DATABASE_PASSWORD',
    'storage_dir' => __DIR__ . '/photos',
    'cookie_secure' => true,
    'max_file_bytes' => 20 * 1024 * 1024,
    'initial_admin' => [
        'username' => 'admin',
        'password_hash' => 'REPLACE_WITH_PASSWORD_HASH',
    ],
];
