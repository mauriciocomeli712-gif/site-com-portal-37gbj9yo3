routerAdd('POST', '/backend/v1/solar/redefinir-senha', (e) => {
  const auth = e.auth
  if (!auth) return e.json(401, { message: 'Não autenticado.' })
  if (auth.getString('role') !== 'admin')
    return e.json(403, { message: 'Apenas administradores podem redefinir senhas.' })

  const info = e.requestInfo()
  const dados = (info && info.body) || {}
  const id = String(dados.id || '').trim()
  const senha = String(dados.senha || '')
  const confirmacao = String(dados.confirmacao || '')

  if (!id) return e.json(400, { message: 'Informe o usuário alvo.' })
  if (senha.length < 8) return e.json(400, { message: 'A senha deve ter no mínimo 8 caracteres.' })
  if (confirmacao && senha !== confirmacao)
    return e.json(400, { message: 'A senha e a confirmação não conferem.' })

  let registro
  try {
    registro = $app.findRecordById('users', id)
  } catch (_) {
    return e.json(404, { message: 'Usuário não encontrado.' })
  }

  try {
    registro.setPassword(senha)
    $app.save(registro)
    console.log('[redefinir-senha] ' + auth.email() + ' redefiniu a senha de ' + registro.email())
    return e.json(200, { ok: true, email: registro.email() })
  } catch (erro) {
    console.log('[redefinir-senha] erro: ' + erro)
    return e.json(400, { message: 'Não foi possível redefinir a senha.' })
  }
})
