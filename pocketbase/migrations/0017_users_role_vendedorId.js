/**
 * Migration 0017 — usuários auth do portal Solar: campos role/vendedorId
 * + vinculação dos usuários já semeados aos registros da coleção vendedores.
 * Idempotente: só grava o que está ausente.
 */
function emailUsuario(app, vendedorId) {
  try {
    const v = app.findRecordById('vendedores', vendedorId)
    return v.getString('email') || null
  } catch (_) {
    return null
  }
}

function registroNome(registro) {
  try {
    return registro.getString('usuario') || registro.getString('nome') || ''
  } catch (_) {
    return ''
  }
}

migrate(
  (app) => {
    // --- 1. campos role / vendedorId na coleção users ----------------------
    const col = app.findCollectionByNameOrId('_pb_users_auth_')
    if (!col.fields.getByName('role')) {
      col.fields.add(
        new SelectField({
          name: 'role',
          type: 'select',
          values: ['admin', 'vendedor'],
          maxSelect: 1,
          required: true,
        }),
      )
    }
    if (!col.fields.getByName('vendedorId')) {
      col.fields.add(new TextField({ name: 'vendedorId' }))
    }
    app.save(col)

    // --- 2. senha aleatória gerada UMA vez, impressa UMA vez no log --------
    // Vale para o admin e para todos os vendedores (mesma senha de acesso).
    const senha = $security.randomString(16)

    // --- 3. e-mails coerentes impressos no log junto com a senha -----------
    const vendedores = [
      { id: 'vendedor000001a', email: 'carlos@solar.demo', nome: 'Carlos Mendes' },
      { id: 'vendedor000002a', email: 'mariana@solar.demo', nome: 'Mariana Souza' },
      { id: 'vendedor000003a', email: 'rafael@solar.demo', nome: 'Rafael Lima' },
      { id: 'vendedor000004a', email: 'juliana@solar.demo', nome: 'Juliana Rocha' },
    ]

    const garantirUsuario = (email, nome, role, vendedorId) => {
      // idempotente: se o e-mail já existe, apenas completa os campos ausentes
      let registro = null
      try {
        registro = app.findAuthRecordByEmail('_pb_users_auth_', email)
      } catch (_) {}
      if (registro) {
        let mudou = false
        if (!registro.getString('role')) {
          registro.set('role', role)
          mudou = true
        }
        if (vendedorId && !registro.getString('vendedorId')) {
          registro.set('vendedorId', vendedorId)
          mudou = true
        }
        if (mudou) {
          app.save(registro)
          console.log(
            `[0017] usuário atualizado: ${email} (${role}, vendedorId=${vendedorId || '—'})`,
          )
        }
        return
      }
      const r = new Record(app.findCollectionByNameOrId('_pb_users_auth_'))
      r.setEmail(email)
      r.setPassword(senha)
      r.setVerified(true)
      r.set('name', nome)
      r.set('role', role)
      if (vendedorId) r.set('vendedorId', vendedorId)
      app.save(r)
      console.log(`[0017] usuário de serviço criado: ${email} (${role})`)
    }

    garantirUsuario('admin@solar.demo', 'Gestor Solar', 'admin', null)

    // --- 4. vincula cada vendedor ao SEU registro de users ---------------
    // (por vendedorId na coleção vendedores — nunca pelo e-mail do usuário,
    // que pode não ser o mesmo e-mail do cadastro de vendedor)
    for (const v of vendedores) {
      let vendedorBanco = null
      try {
        vendedorBanco = app.findRecordById('vendedores', v.id)
      } catch (_) {
        continue
      }
      const emailVendedor = emailUsuario(app, v.id) || v.email
      let registro = null
      try {
        registro = app.findFirstRecordByFilter('users', `vendedorId = "${v.id}"`)
      } catch (_) {}
      if (!registro) {
        // nenhum user já vinculado a este vendedor: cria um novo user de serviço
        // com e-mail coerente (nome do usuário autenticado, sem @) + @solar.demo
        const base =
          String(registroNome(vendedorBanco) || '')
            .trim()
            .toLowerCase() || v.id
        const email = emailVendedor || `${base}@solar.demo`
        const r = new Record(app.findCollectionByNameOrId('_pb_users_auth_'))
        r.setEmail(email)
        r.setPassword(senha)
        r.setVerified(true)
        r.set('name', vendedorBanco.getString('nome') || v.nome)
        r.set('role', 'vendedor')
        r.set('vendedorId', v.id)
        app.save(r)
        console.log(`[0017] usuário criado: ${email} (vendedor, vendedorId=${v.id})`)
      }
    }

    // --- log único com a senha de acesso ----------------------------------
    console.log(
      `[0017] SENHA DE ACESSO (admin e vendedores, use com o e-mail de cada um): ${senha}\n` +
        `  e-mails: admin@solar.demo (admin) · ${vendedores.map((v) => v.email).join(' · ')}`,
    )
  },
  (app) => {
    // down: remove os campos adicionados (usuários criados permanecem)
    const col = app.findCollectionByNameOrId('_pb_users_auth_')
    for (const nome of ['role', 'vendedorId']) {
      const f = col.fields.getByName(nome)
      if (f) col.fields.remove(f)
    }
    app.save(col)
  },
)
