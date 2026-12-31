<?php
// Fala com a Sefaz pelo nfephp. Recebe um pedido em JSON pela entrada e responde em JSON pela saída.
// O certificado e a senha chegam por aqui. Durante a conversa com a Sefaz o nfephp grava a chave, cifrada, numa pasta que só a loja abre e que some no fim. As contas da nota são feitas em server/sefaz.mjs.
declare(strict_types=1);
ini_set('display_errors', 'stderr'); error_reporting(E_ALL & ~E_DEPRECATED & ~E_NOTICE & ~E_WARNING);
date_default_timezone_set('America/Sao_Paulo'); umask(0077);
ob_start();
function responder(array $r): never { while (ob_get_level()) { ob_end_clean(); } echo json_encode($r, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE); exit(0); }
function erro(string $tipo, string $texto): never { responder(['erro' => ['tipo' => $tipo, 'texto' => $texto]]); }

if (PHP_VERSION_ID < 80100) { erro('instalacao', 'O PHP deste computador é antigo. A nota precisa do 8.1 ou mais novo.'); }
$faltam = array_filter(['curl', 'dom', 'gd', 'mbstring', 'openssl', 'simplexml', 'soap', 'zlib'], fn ($e) => !extension_loaded($e));
if ($faltam) { erro('instalacao', 'O PHP está sem: ' . implode(', ', $faltam) . '.'); }
if (!is_file(__DIR__ . '/vendor/autoload.php')) { erro('instalacao', 'Falta a pasta fiscal/vendor da loja. Baixe o projeto de novo.'); }
require __DIR__ . '/vendor/autoload.php'; require __DIR__ . '/cadeado.php';

use NFePHP\Common\Certificate;
use NFePHP\Common\Exception\CertificateException;
use NFePHP\Common\Exception\SoapException;
use NFePHP\Common\Soap\SoapCurl;
use NFePHP\DA\NFe\Daevento;
use NFePHP\DA\NFe\Danfe;
use NFePHP\NFe\Common\Standardize;
use NFePHP\NFe\Complements;
use NFePHP\NFe\Make;
use NFePHP\NFe\Tools;

const ESQUEMA = 'PL_010i';
/** O primeiro valor de uma etiqueta dentro de um XML. */
function valor(string $xml, string $dentro, string $nome): string { $d = new DOMDocument(); if (!@$d->loadXML($xml)) { return ''; } $p = $d->getElementsByTagName($dentro)->item(0); return $p?->getElementsByTagName($nome)->item(0)?->nodeValue ?? ''; }
function tem(string $xml, string $nome): bool { $d = new DOMDocument(); return @$d->loadXML($xml) && $d->getElementsByTagName($nome)->length > 0; }

/** Lê a resposta da Sefaz sobre uma nota: quando ela decidiu, a decisão está em infProt. */
function decisao(string $assinado, string $resposta): array {
    $padrao = (new Standardize())->simpleXml($resposta); $xml = $padrao->asXML(); $onde = tem($xml, 'infProt') ? 'infProt' : $padrao->getName();
    $r = ['cstat' => valor($xml, $onde, 'cStat'), 'motivo' => valor($xml, $onde, 'xMotivo'), 'protocolo' => valor($xml, 'infProt', 'nProt')];
    if ($onde === 'infProt' && in_array($r['cstat'], ['100', '120', '150'], true)) { $r['xml'] = Complements::toAuthorize($assinado, $resposta); }
    return $r;
}
function evento(Tools $t, string $resposta): array {
    $xml = (new Standardize())->simpleXml($resposta)->asXML(); $onde = tem($xml, 'infEvento') ? 'infEvento' : 'retEnvEvento';
    $r = ['cstat' => valor($xml, $onde, 'cStat'), 'motivo' => valor($xml, $onde, 'xMotivo')];
    if (in_array($r['cstat'], ['135', '136', '155'], true)) { $r['evento'] = Complements::toAuthorize($t->lastRequest, $resposta); }
    return $r;
}

try {
    $e = json_decode((string) stream_get_contents(STDIN), true, 64, JSON_THROW_ON_ERROR); $acao = $e['acao'] ?? '';
    // O PDF sai do XML autorizado: não precisa de certificado nem de internet.
    if ($acao === 'danfe') { $d = new Danfe($e['xml']); $d->creditsIntegratorFooter('', false); responder(['pdf' => base64_encode($d->render(''))]); }
    if ($acao === 'carta-pdf') { $d = new Daevento($e['evento'], $e['emitente']); $d->creditsIntegratorFooter('', false); responder(['pdf' => base64_encode($d->render(''))]); }

    $certificado = Certificate::readPfx((string) base64_decode($e['certificado'], true), $e['senha']);
    if ($acao === 'certificado') { responder(['nome' => $certificado->getCompanyName(), 'cnpj' => (string) $certificado->getCnpj(), 'vence' => $certificado->getValidTo()->getTimestamp() * 1000]); }
    $t = new Tools(json_encode($e['config'] + ['schemes' => ESQUEMA, 'versao' => '4.00'], JSON_THROW_ON_ERROR), $certificado); $t->model(55);
    $fala = new SoapCurl($certificado); $fala->setEncriptPrivateKey(true); $raizes = (string) getenv('LOJA_RAIZES'); if (!is_file($raizes)) { erro('instalacao', 'Falta o arquivo fiscal/raizes.pem da loja. Baixe o projeto de novo.'); } $fala->loadCA($raizes); $t->loadSoapClass($fala);
    switch ($acao) {
        case 'situacao':
            $r = $t->sefazStatus($e['config']['siglaUF']); $x = (new Standardize())->simpleXml($r)->asXML(); responder(['cstat' => valor($x, 'retConsStatServ', 'cStat'), 'motivo' => valor($x, 'retConsStatServ', 'xMotivo')]);
        case 'montar':
            $m = new Make(ESQUEMA); foreach ($e['etiquetas'] as [$nome, $dados]) { $m->{"tag$nome"}((object) $dados); }
            $xml = $m->montaNFe(); if ($m->getErrors()) { erro('nota', implode(' ', array_slice($m->getErrors(), 0, 4))); } responder(['chave' => $m->getChave(), 'xml' => $t->signNFe($xml)]);
        case 'enviar': responder(decisao($e['xml'], $t->sefazEnviaLote([$e['xml']], (string) $e['lote'], 1)));
        case 'consultar': responder(decisao($e['xml'], $t->sefazConsultaChave($e['chave'])));
        case 'cancelar':
            $r = evento($t, $t->sefazCancela($e['chave'], $e['motivo'], $e['protocolo'])); if (isset($r['evento'])) { $r['xml'] = Complements::cancelRegister($e['xml'], $r['evento']); } responder($r);
        case 'carta': responder(evento($t, $t->sefazCCe($e['chave'], $e['texto'], (int) $e['vez'])));
        case 'inutilizar':
            $resposta = $t->sefazInutiliza((int) $e['serie'], (int) $e['numero'], (int) $e['numero'], $e['motivo'], null, $e['ano']); $x = (new Standardize())->simpleXml($resposta)->asXML(); $r = ['cstat' => valor($x, 'infInut', 'cStat'), 'motivo' => valor($x, 'infInut', 'xMotivo')];
            if ($r['cstat'] === '102') { $r['xml'] = Complements::toAuthorize($t->lastRequest, $resposta); } responder($r);
        default: erro('pedido', 'Não conheço esse pedido.');
    }
} catch (CertificateException $x) { erro('certificado', $x->getMessage());
} catch (SoapException $x) { erro(preg_match('/certificate|SSL/i', $x->getMessage()) ? 'cadeado' : 'rede', $x->getMessage());
// O pedido já tinha saído para a Sefaz: não dá para dizer que ela recusou.
} catch (Throwable $x) { erro(isset($t) && $acao !== 'montar' && $t->lastRequest !== '' ? 'resposta' : 'nota', $x->getMessage()); }
