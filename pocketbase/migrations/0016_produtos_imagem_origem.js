/**
 * Campo texto `imagemOrigem` na coleção produtos (FRENTE B, continuação 0014).
 * Registra a URL externa que ORIGINOU o arquivo atual de `imagemArquivo`.
 *
 * O cron migraImagensProdutos usa esse campo para detectar que a URL externa
 * TROCOU depois da migração (usuária corrige a foto depois de importar) e
 * re-baixa a nova foto, substituindo o arquivo antigo. Sem ele, um produto já
 * migrado ficava preso para sempre no placeholder/imagem antiga: o cron pulava
 * quem já tinha arquivo e o front prefere o arquivo à URL externa.
 *
 * Idempotente: cria o campo só se ele ainda não existir.
 */
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('produtos')
    if (!col.fields.getByName('imagemOrigem')) {
      col.fields.add(new TextField({ name: 'imagemOrigem' }))
    }
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('produtos')
    if (col.fields.getByName('imagemOrigem')) col.fields.removeByName('imagemOrigem')
    app.save(col)
  },
)
