/**
 * 0010 — Trava no banco contra produtos duplicados.
 *
 * O usuário pediu "usar os códigos como chave primária": a trava real é um
 * índice UNIQUE em produtos.codigo (o id interno do PocketBase permanece a
 * chave primária). Antes de criar o índice, a migration apaga registros
 * gêmeos (mesmo código, comparado trim+caixa) — autorizados pelo usuário —
 * mantendo o mais RECENTE por created (padrão da app: atualiza -created).
 */
migrate(
  (app) => {
    // 1. Deduplicação: de cada grupo de gêmeos, fica só o mais recente.
    //    Comparação normalizada (trim + minúsculas) — "3026" == " 3026 ".
    app
      .db()
      .newQuery(`
    DELETE FROM produtos WHERE id IN (
      SELECT p.id FROM produtos p
      JOIN (
        SELECT lower(trim(codigo)) AS chave, MAX(created) AS criado
        FROM produtos
        WHERE trim(codigo) != ''
        GROUP BY lower(trim(codigo))
        HAVING COUNT(*) > 1
      ) d ON lower(trim(p.codigo)) = d.chave
      WHERE p.created != d.criado
    )
  `)
      .execute()

    // 2. Se ainda assim sobrou gêmeo (dois criados no MESMO segundo), o índice
    //    abaixo falha com UNIQUE constraint failed e a migration é reprovada —
    //    o relatório mostra o erro em vez de deixar a trava pela metade.
    const col = app.findCollectionByNameOrId('produtos')
    col.addIndex('idx_produtos_codigo', true, 'codigo', '')
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('produtos')
    col.removeIndex('idx_produtos_codigo')
    app.save(col)
  },
)
