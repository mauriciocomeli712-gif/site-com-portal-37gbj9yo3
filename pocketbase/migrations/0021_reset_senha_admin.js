/**
 * Migration 0021 — reset da senha do admin (admin@solar.demo).
 *
 * O dono esqueceu a senha e não consegue entrar. Aqui a senha é GERADA
 * aleatoriamente forte (16 caracteres) e aplicada ao registro admin@solar.demo
 * em users — idempotente: se o registro não existir, é criado com role=admin
 * e a senha gerada; se existir, só a senha é redefinida (role/vendedorId ficam
 * como estão).
 *
 * A senha NÃO mora em código nem em constante: o log da migration imprime UMA
 * única vez o bloco "SENHA DO ADMIN (anote!)" com e-mail + senha em texto
 * plano, no mesmo estilo da 0020 (leia no output de deploy no painel Skip
 * Cloud). Rodar a migration de novo gera OUTRA senha e imprime de novo.
 */

migrate(
  (app) => {
    const email = 'admin@solar.demo'
    const senha = $security.randomString(16)

    let registro = null
    try {
      registro = app.findAuthRecordByEmail('_pb_users_auth_', email)
    } catch (_) {
      registro = null
    }

    if (registro) {
      registro.setPassword(senha)
      registro.setVerified(true)
      // role obrigatório no schema — só preenche se o registro não tem
      if (!registro.getString('role')) registro.set('role', 'admin')
      app.save(registro)
      console.log(`[0021] senha redefinida para o admin existente (${email})`)
    } else {
      const users = app.findCollectionByNameOrId('_pb_users_auth_')
      const novo = new Record(users)
      novo.setEmail(email)
      novo.setPassword(senha)
      novo.setVerified(true)
      novo.set('name', 'Admin Solar')
      novo.set('role', 'admin')
      app.save(novo)
      console.log(`[0021] usuário admin não existia — criado com role=admin (${email})`)
    }

    // log único e destacado para o dono anotar
    console.log(
      '[0021] ================== SENHA DO ADMIN (anote!) ==================\n' +
        `  ${email}: ${senha}\n` +
        '[0021] =============================================================',
    )
  },
  (app) => {
    // down: sem reversão de senha (não há para onde voltar) — no-op
  },
)
