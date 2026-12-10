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
//   - rate limit básico em memória por IP (30 req/min)
//

routerAdd(
  'POST',
  '/backend/v1/service-token',
  (e) => {
    const requisição = e.request

    // --- proteção de origem -------------------------------------------
    const origem = requisição.headers.get('Origin') || requisição.headers.get('Referer') || ''
    const hostBackend = requisição.host
    if (
      origem &&
      !origem.includes(hostBackend) &&
      !origem.includes('goskip.app') &&
      !origem.includes('goskip.dev') &&
      !origem.includes('localhost')
    ) {
      throw new BadRequestError('origem não permitida')
    }

    // --- rate limit básico (em memória, por IP) ------------------------
    const ip = requisição.remoteAddr().split(':')[0]
    const agora = Date.now()
    const janela = 60 * 1000
    const limite = 30
    if (!chamadasPorIp[ip]) chamadasPorIp[ip] = []
    chamadasPorIp[ip] = chamadasPorIp[ip].filter((t) => agora - t < janela)
    if (chamadasPorIp[ip].length >= limite) {
      throw new TooManyRequestsError('muitas requisições')
    }
    chamadasPorIp[ip].push(agora)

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
