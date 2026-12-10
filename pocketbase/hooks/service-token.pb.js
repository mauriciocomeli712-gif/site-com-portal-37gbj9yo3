//
// Rota de sessão de serviço para o front.
//
// O front NÃO guarda mais senha nenhuma: garantirAuthPb() chama esta rota,
// que roda dentro do servidor PocketBase e resolve o usuário de serviço
// (admin@solar.demo) usando a instância local — sem autenticação vinda do
// cliente. Devolve { token, modelo } no MESMO formato que o authWithPassword
// devolvia, para que o authStore/localStorage continuem se comportando igual.
//
// O token devolvido permite escrita nas coleções (as regras exigem
// @request.auth.id != ''). Proteção incluída (leve, sem OAuth):
//   - só aceita requisições com Origin/Referer apontando para o próprio app
//   - rate limit básico em memória por IP (30 req/min), guardado no
//     $app.store() (a JSVM executa cada callback num pool de VMs separado,
//     então variáveis de top-level do arquivo NÃO sobrevivem entre requests)
//
// Notas de API (PocketBase v0.36, JSVM):
//   - o objeto http.Request exposto ao JS chama-se `header` (não `headers`);
//     `e.request.headers.get(...)` devolve undefined e quebra com
//     "Cannot read property 'get' of undefined or null" (bug da v0.0.88).
//   - o IP do cliente não vem de request.remoteAddr(): usa-se e.remoteIP().
//

routerAdd(
  'POST',
  '/backend/v1/service-token',
  (e) => {
    const LIMITE_POR_JANELA = 30
    const JANELA_MS = 60 * 1000

    // --- proteção de origem -------------------------------------------
    // header (singular) é o nome exposto pela JSVM; `.get` sobre ele funciona.
    const origem = e.request.header.get('Origin') || e.request.header.get('Referer') || ''
    const hostBackend = e.request.host
    if (
      origem &&
      !origem.includes(hostBackend) &&
      !origem.includes('goskip.app') &&
      !origem.includes('goskip.dev') &&
      !origem.includes('localhost')
    ) {
      throw new BadRequestError('origem não permitida')
    }

    // --- rate limit básico (em memória, por IP, via $app.store) --------
    let ip = 'desconhecido'
    try {
      ip = e.remoteIP() || 'desconhecido'
    } catch (_) {
      ip = 'desconhecido'
    }
    const agora = Date.now()
    const loja = $app.store()
    const bruto = loja.get('serviceTokenChamadasPorIp') || {}
    // o store devolve objetos Go (TygojaDict): normaliza para JS de verdade
    const porIp = JSON.parse(JSON.stringify(bruto))
    const lista = Array.isArray(porIp[ip]) ? porIp[ip] : []
    const vivas = lista.filter((t) => agora - t < JANELA_MS)
    if (vivas.length >= LIMITE_POR_JANELA) {
      throw new TooManyRequestsError('muitas requisições')
    }
    vivas.push(agora)
    porIp[ip] = vivas
    loja.set('serviceTokenChamadasPorIp', porIp)

    // --- resolve o usuário de serviço internamente ---------------------
    let record
    try {
      record = $app.findAuthRecordByEmail('users', 'admin@solar.demo')
    } catch (_) {
      throw new NotFoundError('usuário de serviço não configurado')
    }

    // --- gera o token de auth do registro ------------------------------
    const token = record.newAuthToken()
    if (!token) {
      throw new Error('não foi possível gerar o token de serviço')
    }

    // --- devolve { token, modelo } no formato do authStore -------------
    return e.json(200, {
      token: token,
      modelo: {
        id: record.id,
        email: record.email(),
        verified: record.verified(),
        collectionId: record.collection().id,
        collectionName: 'users',
      },
    })
  },
  $apis.skipSuccessActivityLog(),
)
