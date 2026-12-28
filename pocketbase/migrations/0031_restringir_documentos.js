/// <reference path="../pb_data/types.d.ts" />
/**
 * Restringe DOCUMENTOS por papel (opção A decidida pelo usuário):
 * - list/view: admin vê tudo; vendedor vê só os próprios documentos
 *   (campo "vendedorId" do documento = "vendedorId" do usuário logado,
 *   mesmo padrão da migration 0029 para clientes);
 * - create: qualquer logado (comportamento atual, inalterado);
 * - update: admin, OU dono enquanto o documento NÃO está aprovado/faturado
 *   (status literais do select live: rascunho, enviado, aguardando_aprovacao,
 *   devolvido, cancelado são editáveis pelo dono; aprovado e faturado não);
 * - delete: só admin.
 */
migrate(
  (app) => {
    const colecao = app.findCollectionByNameOrId('documentos')
    if (!colecao) throw new Error('Coleção documentos não encontrada')

    const dono = 'vendedorId != "" && vendedorId = @request.auth.vendedorId'
    const statusEditavel =
      '(status = "rascunho" || status = "enviado" || status = "aguardando_aprovacao" || status = "devolvido" || status = "cancelado")'

    colecao.listRule = '@request.auth.role = "admin" || (' + dono + ')'
    colecao.viewRule = '@request.auth.role = "admin" || (' + dono + ')'
    colecao.createRule = '@request.auth.id != ""'
    colecao.updateRule =
      '@request.auth.role = "admin" || ((' + dono + ') && ' + statusEditavel + ')'
    colecao.deleteRule = '@request.auth.role = "admin"'
    app.save(colecao)
  },
  (app) => {
    // rollback: restaura as regras anteriores (qualquer logado lê/edita/apaga)
    const colecao = app.findCollectionByNameOrId('documentos')
    if (!colecao) return
    const regra = '@request.auth.id != ""'
    colecao.listRule = regra
    colecao.viewRule = regra
    colecao.createRule = regra
    colecao.updateRule = regra
    colecao.deleteRule = regra
    app.save(colecao)
  },
)
