<?php
// O nfephp fala com a Sefaz sem conferir quem está do outro lado. Aqui a loja confere, sem mexer no pacote:
// estas funções têm o nome das do PHP dentro da pasta dele, e por isso são as que ele chama.
declare(strict_types=1);
namespace NFePHP\Common\Soap;

function curl_setopt(\CurlHandle $c, int $opcao, mixed $valor): bool {
    if ($opcao === CURLOPT_SSL_VERIFYPEER) { $valor = true; }
    if ($opcao === CURLOPT_SSL_VERIFYHOST) { $valor = 2; }
    return \curl_setopt($c, $opcao, $valor);
}
