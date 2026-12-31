<?php
// Os pacotes já vêm com a loja, então ninguém precisa do Composer. As versões estão em fiscal/LEIA.md.
spl_autoload_register(static function (string $classe): void {
    static $onde = ['NFePHP\\NFe\\' => 'sped-nfe/src/', 'NFePHP\\Common\\' => 'sped-common/src/', 'NFePHP\\DA\\' => 'sped-da/src/', 'NFePHP\\Gtin\\' => 'sped-gtin/src/', 'JsonSchema\\' => 'json-schema/src/JsonSchema/', 'Psr\\Log\\' => 'psr-log/src/', 'Com\\Tecnick\\Barcode\\' => 'tc-lib-barcode/src/', 'Com\\Tecnick\\Color\\' => 'tc-lib-color/src/'];
    foreach ($onde as $nome => $pasta) {
        if (str_starts_with($classe, $nome)) { $f = __DIR__ . '/' . $pasta . str_replace('\\', '/', substr($classe, strlen($nome))) . '.php'; if (is_file($f)) { require $f; } return; }
    }
});
