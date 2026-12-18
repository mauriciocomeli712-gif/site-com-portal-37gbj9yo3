/**
 * Rota de serviço: migra imagens externas de produtos para arquivos do banco
 * (FRENTE B). Post no cron a cada 30 min, mas é IDEMPOTENTE — cada rodada só
 * pega produtos SEM imagemArquivo e COM URL externa http(s) no campo `imagem`.
 *
 * Para cada produto:
 *   1. baixa a imagem via $http.send (timeout 12s, User-Agent de navegador);
 *   2. valida Content-Type de imagem e tamanho (máx 6 MB, o limite do campo);
 *   3. grava os bytes no campo file `imagemArquivo` ($filesystem.fileFromBytes);
 *   4. em qualquer falha (404, origem fora do ar, tipo/tamanho inválido) NÃO
 *      altera o registro — a URL externa antiga continua valendo como fallback
 *      — e registra no console para investigação.
 *
 * Tolerância a rate limit: pausa de 150 ms entre downloads e 1 retentativa
 * após 2 s em erros de rede/status >= 500. Rodar de novo nunca rebaixa uma
 * imagem já migrada (o filtro exclui quem já tem imagemArquivo) nem duplica.
 *
 * Convenções do JSVM respeitadas: nada de variável top-level visível nos
 * callbacks — todo estado vive dentro da função roteada.
 */
cronAdd('migraImagensProdutos', '*/30 * * * *', () => {
  const PAUSA_MS = 150
  const RETARDA_MS = 2000
  const TAMANHO_MAX = 6291456

  const dorme = (ms) => {
    const fim = Date.now() + ms
    while (Date.now() < fim) {
      // espera ocupada do JSVM (não há sleep assíncrono disponível no cron)
    }
  }

  const baixar = (url) => {
    const tentativa = () =>
      $http.send({
        url,
        method: 'GET',
        timeout: 12000,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (compatible; PortalSolar/1.0; +migracao de imagens do catalogo)',
        },
      })
    let resposta = tentativa()
    if (resposta.statusCode >= 500 || resposta.statusCode === 0) {
      dorme(RETARDA_MS)
      resposta = tentativa()
    }
    return resposta
  }

  const extensoes = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  }

  const migrar = (produto) => {
    const url = (produto.getString('imagem') || '').trim()
    if (!/^https?:\/\//i.test(url)) return null
    // produto JÁ migrado: re-migra quando a URL externa TROCOU desde a migração
    // (usuária corrige a foto depois de importar — hoje o produto ficava preso
    // para sempre no placeholder/na imagem antiga, pois o cron pulava quem já
    // tinha arquivo e o front prefere o arquivo à URL externa). Detecta a troca
    // comparando a URL atual com a que originou o arquivo gravado (registrada
    // no nome do arquivo: produto-<id> não muda; guardamos a URL de origem no
    // registro na primeira migração — campo texto `imagemOrigem`, migration 0016).
    if (produto.getString('imagemArquivo')) {
      const origem = produto.getString('imagemOrigem') || ''
      if (!origem || origem === url) return null // nada mudou: já migrado
      // URL trocou: limpa o arquivo e RE-MIGRA da nova URL (abaixo)
      produto.set('imagemArquivo', '')
    }

    let resposta
    try {
      resposta = baixar(url)
    } catch (erro) {
      console.warn(`migraImagensProdutos: falha de rede em ${produto.id} (${url}): ${erro}`)
      return 'falha'
    }
    if (resposta.statusCode !== 200) {
      console.warn(
        `migraImagensProdutos: HTTP ${resposta.statusCode} em ${produto.id} (${url}) — mantém URL externa`,
      )
      return 'falha'
    }

    const tipo = String(
      (resposta.headers &&
        resposta.headers['Content-Type'] &&
        resposta.headers['Content-Type'][0]) ||
        (resposta.headers &&
          resposta.headers['content-type'] &&
          resposta.headers['content-type'][0]) ||
        '',
    ).split(';')[0]
    const extensao = extensoes[tipo]
    if (!extensao) {
      console.warn(
        `migraImagensProdutos: tipo "${tipo || 'desconhecido'}" não é imagem em ${produto.id} — mantém URL externa`,
      )
      return 'falha'
    }
    if (resposta.body && resposta.body.length > TAMANHO_MAX) {
      console.warn(
        `migraImagensProdutos: imagem de ${produto.id} tem ${(resposta.body.length / 1048576).toFixed(1)} MB (> 6 MB) — recusada, mantém URL externa`,
      )
      return 'falha'
    }

    try {
      produto.set(
        'imagemArquivo',
        $filesystem.fileFromBytes(resposta.body, `produto-${produto.id}.${extensao}`),
      )
      produto.set('imagemOrigem', url)
      $app.save(produto)
      return 'migrado'
    } catch (erro) {
      console.warn(`migraImagensProdutos: erro ao gravar arquivo de ${produto.id}: ${erro}`)
      return 'falha'
    }
  }

  let migrados = 0
  let falhas = 0
  let lidos = 0
  try {
    // Pendentes: sem arquivo E com URL externa (primeira migração) — OU com
    // arquivo cuja URL de origem registrada difere da URL atual (re-migração:
    // usuária corrigiu a foto depois do import/da primeira migração).
    const registros = $app.findRecordsByFilter('produtos', 'imagem != ""', '-created', 500, 0)
    for (const produto of registros) {
      const url = (produto.getString('imagem') || '').trim()
      if (!/^https?:\/\//i.test(url)) continue
      const origem = (produto.getString('imagemOrigem') || '').trim()
      if (produto.getString('imagemArquivo') && (!origem || origem === url)) continue
      lidos += 1
      const resultado = migrar(produto)
      if (resultado === 'migrado') migrados += 1
      else if (resultado === 'falha') {
        falhas += 1
        dorme(PAUSA_MS)
      }
    }
  } catch (erro) {
    console.error(`migraImagensProdutos: erro no lote: ${erro}`)
  }
  if (lidos > 0)
    console.log(
      `migraImagensProdutos: ${lidos} produto(s) pendentes, ${migrados} migrado(s), ${falhas} com falha (mantidos na URL externa)`,
    )
})
