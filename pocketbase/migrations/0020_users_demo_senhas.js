/**
 * Migration 0020 — completa o que a 0017 não pôde fazer (ela era idempotente e
 * não sobrescreve registros existentes):
 *
 *  1. carlos@solar.demo ficou com role VAZIO → preenche com "vendedor" e liga
 *     o vendedorId ao registro de vendedores de nome "Carlos" (fallback: e-mail
 *     carlos@solar.demo).
 *  2. A senha aleatória da 0017 só foi usada em usuários NOVOS — todos os users
 *     demo já existiam, então ninguém recebeu senha conhecida. Aqui CADA user
 *     demo recebe UMA senha aleatória própria, forte, e o log da migration
 *     imprime UMA vez a lista "email: senha" para o dono anotar.
 *
 * Ambiente de teste, banco descartável — sobrescrever senhas é o objetivo.
 * Idempotente: gera senhas novas a cada aplicação em banco vazio, mas só toca
 * nos usuários demo (e-mails @solar.demo + o gmail do dono).
 */
const USUARIOS_DEMO = [
  'admin@solar.demo',
  'mariana@solar.demo',
  'rafael@solar.demo',
  'juliana@solar.demo',
  'mauriciocomeli712@gmail.com',
]

migrate(
  (app) => {
    const linhas = []

    // --- 1. role/vendedorId do carlos@solar.demo -------------------------
    let carlos = null
    try {
      carlos = app.findAuthRecordByEmail('_pb_users_auth_', 'carlos@solar.demo')
    } catch (_) {
      carlos = null
    }
    if (carlos) {
      let mudou = false
      if (!carlos.getString('role')) {
        carlos.set('role', 'vendedor')
        mudou = true
      }
      if (!carlos.getString('vendedorId')) {
        // procura o vendedor de nome Carlos, com fallback ao e-mail
        let vendedorId = ''
        try {
          const v = app.findFirstRecordByFilter('vendedores', "nome ~ 'Carlos'")
          vendedorId = v.id
        } catch (_) {}
        if (!vendedorId) {
          try {
            const v = app.findFirstRecordByFilter('vendedores', "email = 'carlos@solar.demo'")
            vendedorId = v.id
          } catch (_) {}
        }
        if (vendedorId) {
          carlos.set('vendedorId', vendedorId)
          mudou = true
          console.log(`[0020] carlos@solar.demo vinculado ao vendedor ${vendedorId}`)
        } else {
          console.log('[0020] AVISO: nenhum registro de vendedor Carlos encontrado')
        }
      }
      if (mudou) app.save(carlos)
    } else {
      console.log('[0020] AVISO: usuário carlos@solar.demo não encontrado')
    }

    // --- 2. senha nova por usuário, impressa uma única vez ---------------
    for (const email of USUARIOS_DEMO) {
      let registro = null
      try {
        registro = app.findAuthRecordByEmail('_pb_users_auth_', email)
      } catch (_) {
        continue
      }
      const senha = $security.randomString(16)
      registro.setPassword(senha)
      registro.setVerified(true)
      // garante role preenchido: admin para o admin, vendedor para os demais
      if (!registro.getString('role')) {
        registro.set('role', email === 'admin@solar.demo' ? 'admin' : 'vendedor')
      }
      app.save(registro)
      linhas.push(`${email}: ${senha}`)
    }

    // log único e claro para o dono anotar
    console.log(
      '[0020] ================== SENHAS DE ACESSO (anote!) ==================\n' +
        linhas.map((l) => `  ${l}`).join('\n') +
        '\n[0020] ================================================================',
    )
    if (linhas.length < USUARIOS_DEMO.length) {
      const faltando = USUARIOS_DEMO.filter((e) => !linhas.some((l) => l.startsWith(`${e}:`)))
      console.log(`[0020] AVISO: usuários não encontrados: ${faltando.join(', ')}`)
    }
  },
  (app) => {
    // down: sem reversão de senhas (não há para onde voltar) — no-op
  },
)
