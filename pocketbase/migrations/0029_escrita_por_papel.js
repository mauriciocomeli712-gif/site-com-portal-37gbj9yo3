/// <reference path="../pb_data/types.d.ts" />
/**
 * Restringe ESCRITA por papel em coleções que estavam abertas demais
 * (regra "@request.auth.id != ''" deixava qualquer usuário logado gravar).
 * Leitura fica como está. Documentos NÃO são tocados aqui (escopo maior,
 * sem aprovação do usuário ainda).
 *
 * Uso real verificado no src/:
 * - politicasComissao, condicoesPagamento: só telas de admin gravam.
 * - custosProduto/historicoCustos: gravação via painel admin (importador/custos).
 * - clientes: vendedor cadastra (create) e edita APENAS clientes da própria
 *   carteira (vendedorPrincipal = login do vendedor, v0.0.146); admin pode tudo.
 * - notificacoes: create/delete só admin; update do status de leitura pelo
 *   destinatário (campo email) ou admin.
 * - avisos: vendedor só LÊ e marca como lida (update pelo campo destinatario);
 *   create/delete são do gestor (admin).
 */
migrate(
  (app) => {
    const colecoes = {
      politicasComissao: {
        create: '@request.auth.role = "admin"',
        update: '@request.auth.role = "admin"',
        delete: '@request.auth.role = "admin"',
      },
      condicoesPagamento: {
        create: '@request.auth.role = "admin"',
        update: '@request.auth.role = "admin"',
        delete: '@request.auth.role = "admin"',
      },
      custosProduto: {
        create: '@request.auth.role = "admin"',
        update: '@request.auth.role = "admin"',
        delete: '@request.auth.role = "admin"',
      },
      historicoCustos: {
        create: '@request.auth.role = "admin"',
        update: '@request.auth.role = "admin"',
        delete: '@request.auth.role = "admin"',
      },
      // clientes: vendedor grava só na própria carteira (dono do registro);
      // campo "vendedorPrincipal" aponta para o vendedor (login do usuário).
      clientes: {
        create: '@request.auth.id != ""',
        update:
          '@request.auth.role = "admin" || (@request.auth.role = "vendedor" && vendedorPrincipal != "" && vendedorPrincipal = @request.auth.vendedorId)',
        delete:
          '@request.auth.role = "admin" || (@request.auth.role = "vendedor" && vendedorPrincipal != "" && vendedorPrincipal = @request.auth.vendedorId)',
      },
      // notificacoes: update do status de leitura pelo DESTINATÁRIO (campo
      // "destinatario" guarda o e-mail do destinatário) ou admin.
      notificacoes: {
        create: '@request.auth.role = "admin"',
        update:
          '@request.auth.role = "admin" || (@request.auth.id != "" && destinatario != "" && destinatario = @request.auth.email)',
        delete: '@request.auth.role = "admin"',
      },
      // avisos: vendedor só lê e marca como lida (update pelo campo
      // "vendedorId", que guarda o id do vendedor/dono do aviso); create e
      // delete são do gestor.
      avisos: {
        create: '@request.auth.role = "admin"',
        update:
          '@request.auth.role = "admin" || (@request.auth.role = "vendedor" && vendedorId != "" && vendedorId = @request.auth.vendedorId)',
        delete: '@request.auth.role = "admin"',
      },
    }

    for (const [nome, regras] of Object.entries(colecoes)) {
      const colecao = app.findCollectionByNameOrId(nome)
      if (!colecao) throw new Error(`Coleção ${nome} não encontrada`)
      colecao.createRule = regras.create
      colecao.updateRule = regras.update
      colecao.deleteRule = regras.delete
      app.save(colecao)
    }
  },
  (app) => {
    // rollback: volta ao estado anterior ("@request.auth.id != ''")
    const nomes = [
      'politicasComissao',
      'condicoesPagamento',
      'custosProduto',
      'historicoCustos',
      'clientes',
      'notificacoes',
      'avisos',
    ]
    for (const nome of nomes) {
      const colecao = app.findCollectionByNameOrId(nome)
      if (!colecao) continue
      colecao.createRule = '@request.auth.id != ""'
      colecao.updateRule = '@request.auth.id != ""'
      colecao.deleteRule = '@request.auth.id != ""'
      app.save(colecao)
    }
  },
)
