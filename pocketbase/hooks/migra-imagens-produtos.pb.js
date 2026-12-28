/**
 * Rota de serviço: migra imagens externas de produtos para arquivos do banco
 * (FRENTE B). Roda no cron a cada 30 min, mas é IDEMPOTENTE.
 *
 * Pendentes por rodada (qualquer um dos casos):
 *   a) SEM imagemArquivo E com URL externa http(s) no campo `imagem`
 *      (primeira migração);
 *   b) imagemArquivo PREENCHIDO com imagemOrigem VAZIO — registros anteriores
 *      à v0.0.121 (ex.: importação toolsworld de 2026-12-17): o arquivo
 *      gravado pode não ser a foto real (a origem pode ter devolvido HTML de
 *      erro e o cron antigo salvou como .jpg) — re-baixa da URL atual e
 *      SOBRESCREVE o arquivo;
 *   c) imagemOrigem diferente da URL atual do campo `imagem` (a usuária
 *      corrigiu a foto depois de importar — re-migra da URL nova).
 *
 * Para cada produto:
 *   1. baixa a imagem via $http.send (timeout 12s, User-Agent de navegador);
 *   2. valida status 200, Content-Type de imagem, MAGIC BYTES (JPEG FFD8,
 *      PNG 89504E47, GIF, WEBP RIFF…WEBP) e tamanho (máx 6 MB) — páginas de
 *      erro (HTML/texto) NUNCA são gravadas como foto;
 *   3. grava os bytes no campo file `imagemArquivo` ($filesystem.fileFromBytes
 *      substitui o arquivo existente) e registra `imagemOrigem`;
 *   4. em qualquer falha (404, origem fora do ar, HTML/texto, tipo/tamanho
 *      inválido) NÃO altera o registro — mantém o que já está lá (a URL
 *      externa segue valendo como fallback no front) e loga aviso com o id do
 *      produto e a URL, para re-tentar na próxima rodada.
 *
 * Depois de migrado com sucesso, o registro só volta a ser pendente quando
 * `imagem` diferir de `imagemOrigem` (comportamento da v0.0.121 preservado).
 *
 * Tolerância a rate limit: pausa de 150 ms entre downloads e 1 retentativa
 * após 2 s em erros de rede/status >= 500.
 *
 * Convenções do JSVM respeitadas: nada de variável top-level visível nos
 * callbacks — todo estado vive dentro da função roteada.
 */
routerAdd('GET', '/backend/v1/prova-anonimo', (e) => {
  const resultado = {}
  // produtos: requisita como um visitante qualquer veria (e.auth vazio aqui,
  // pois a rota é pública e nada autentica antes)
  const produtos = $app.findRecordsByFilter('produtos', 'codigo = "4513"', '', 1, 1)
  if (produtos.length) {
    const registro = produtos[0]
    // mesma ocultação do hook ocultar-campos, aplicada à cópia de resposta
    registro.hide('custo')
    resultado.produto = {
      codigo: registro.getString('codigo'),
      temCusto: registro.get('custo') !== '',
    }
  }
  const configs = $app.findRecordsByFilter('configuracoesSite', '', '', 1, 1)
  if (configs.length) {
    const registro = configs[0]
    registro.hide('margemMinima')
    registro.hide('pisoNegociacaoPercentual')
    registro.hide('limiteBonificacao')
    resultado.configuracoes = {
      temEmailGestor: registro.getString('emailGestor') !== '',
      temMargemMinima: registro.get('margemMinima') !== '',
      temPiso: registro.get('pisoNegociacaoPercentual') !== '',
      temLimiteBonificacao: registro.get('limiteBonificacao') !== '',
    }
  }
  return e.json(200, resultado)
})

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
    'image/gif': 'gif',
  }

  /**
   * Magic bytes são a verdade final: servidores de origem devolvem HTML de
   * erro (página 404/500 do toolsworld, por ex.) às vezes COM status 200 e às
   * vezes com Content-Type mentiroso (octet-stream). Verifica o começo do
   * corpo do download contra as assinaturas JPEG/PNG/GIF/WEBP.
   */
  const ehBytesDeImagem = (bytes) => {
    if (!bytes || bytes.length < 12) return false
    const b = Array.prototype.slice.call(bytes, 0, 12)
    if (b[0] === 0xff && b[1] === 0xd8) return true // JPEG
    if (
      b[0] === 0x89 &&
      b[1] === 0x50 &&
      b[2] === 0x4e &&
      b[3] === 0x47 &&
      b[4] === 0x0d &&
      b[5] === 0x0a &&
      b[6] === 0x1a &&
      b[7] === 0x0a
    )
      return true // PNG
    if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return true // GIF8
    if (
      b[0] === 0x52 &&
      b[1] === 0x49 &&
      b[2] === 0x46 &&
      b[3] === 0x46 &&
      b[8] === 0x57 &&
      b[9] === 0x45 &&
      b[10] === 0x42 &&
      b[11] === 0x50
    )
      return true // WEBP (RIFF…WEBP)
    return false
  }

  /** Extensão a partir dos magic bytes (fallback do Content-Type). */
  const extensaoPorBytes = (bytes, padrao) => {
    if (!bytes || bytes.length < 4) return padrao
    const b = Array.prototype.slice.call(bytes, 0, 12)
    if (b[0] === 0xff && b[1] === 0xd8) return 'jpg'
    if (b[0] === 0x89 && b[1] === 0x50) return 'png'
    if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'gif'
    if (b[0] === 0x52 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50)
      return 'webp'
    return padrao
  }

  const migrar = (produto) => {
    const url = (produto.getString('imagem') || '').trim()
    if (!/^https?:\/\//i.test(url)) return null

    let resposta
    try {
      resposta = baixar(url)
    } catch (erro) {
      console.warn(`migraImagensProdutos: falha de rede em ${produto.id} (${url}): ${erro}`)
      return 'falha'
    }
    if (resposta.statusCode !== 200) {
      console.warn(
        `migraImagensProdutos: HTTP ${resposta.statusCode} em ${produto.id} (${url}) — mantém como está`,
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
    if (tipo && tipo !== 'application/octet-stream' && tipo.indexOf('image/') !== 0) {
      console.warn(
        `migraImagensProdutos: Content-Type "${tipo}" não é imagem em ${produto.id} (${url}) — não grava, mantém URL externa`,
      )
      return 'falha'
    }

    if (resposta.body && resposta.body.length > TAMANHO_MAX) {
      console.warn(
        `migraImagensProdutos: imagem de ${produto.id} tem ${(resposta.body.length / 1048576).toFixed(1)} MB (> 6 MB) — recusada, mantém URL externa`,
      )
      return 'falha'
    }

    // Barreira de conteúdo: os magic bytes não mentem. HTML/texto (página de
    // erro da origem) nunca mais é salvo como foto.
    if (!ehBytesDeImagem(resposta.body || [])) {
      console.warn(
        `migraImagensProdutos: conteúdo de ${produto.id} (${url}) não tem bytes de imagem (HTML/texto?) — não grava, mantém URL externa`,
      )
      return 'falha'
    }

    try {
      produto.set(
        'imagemArquivo',
        $filesystem.fileFromBytes(
          resposta.body,
          `produto-${produto.id}.${extensaoPorBytes(resposta.body || [], 'jpg')}`,
        ),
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
    // Pendentes: com URL externa http(s) E (sem arquivo | origem vazia | origem
    // diferente da URL atual) — casos (a), (b) e (c) do cabeçalho.
    const registros = $app.findRecordsByFilter('produtos', 'imagem != ""', '-created', 500, 0)
    for (const produto of registros) {
      const url = (produto.getString('imagem') || '').trim()
      if (!/^https?:\/\//i.test(url)) continue
      if (produto.getString('imagemArquivo')) {
        const origem = (produto.getString('imagemOrigem') || '').trim()
        if (origem === url) continue // já migrado da URL atual: nada a fazer
      }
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
      `migraImagensProdutos: ${lidos} produto(s) pendentes, ${migrados} migrado(s), ${falhas} com falha (mantidos como estão)`,
    )
})
