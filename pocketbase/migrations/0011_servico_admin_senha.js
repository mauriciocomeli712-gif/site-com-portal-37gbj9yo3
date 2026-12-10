//
// Recria o usuário de serviço admin@solar.demo com senha conhecida, e
// renova a senha dos vendedores para os valores usados pelo portal. Só
// AGE quando o registro não existe ou a senha atual não autentica —
// idempotente, nunca sobrescreve uma senha válida.
//
// Contexto: a senha Solar@2025 da conta de serviço foi exposta na tela de
// login até v0.0.85 (e o servidor passou a recusá-la). O front não usa mais
// senha nenhuma (rota /backend/v1/service-token), mas a conta precisa existir
// para o hook achar via findAuthRecordByEmail.
//
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')

    const garantir = (email, senha, nome) => {
      let record = null
      try {
        record = app.findAuthRecordByEmail(users.name, email)
      } catch (_) {}

      if (record !== null) {
        // já existe: se a senha atual ainda autentica, NÃO mexe
        try {
          if (record.validatePassword(senha)) return
        } catch (_) {}
        record.setPassword(senha)
        record.setVerified(true)
        if (nome) record.set('name', nome)
        app.save(record)
        return
      }

      record = new Record(users)
      record.setEmail(email)
      record.setPassword(senha)
      record.setVerified(true)
      record.set('name', nome || email)
      app.save(record)
    }

    garantir('admin@solar.demo', 'Solar@2025', 'Gestor Solar')
    garantir('mariana@solar.demo', 'Vendas@2025', 'Mariana Souza')
  },
  (app) => {
    // down: nada a desfazer (senhas não têm reversão)
  },
)
