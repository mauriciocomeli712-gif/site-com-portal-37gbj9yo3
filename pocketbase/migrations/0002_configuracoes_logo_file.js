/**
 * Adiciona o campo file `logoArquivo` à coleção configuracoesSite.
 * A logo da empresa passa a ser um upload nativo do PocketBase (antes o painel
 * tentava gravar base64 num campo url, que rejeitava silenciosamente).
 */
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('configuracoesSite')
    if (!col.fields.getByName('logoArquivo')) {
      col.fields.add(
        new FileField({
          name: 'logoArquivo',
          maxSelect: 1,
          maxSize: 2097152,
          mimeTypes: ['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp'],
          thumbs: ['200x0'],
        }),
      )
    }
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('configuracoesSite')
    if (col.fields.getByName('logoArquivo')) col.fields.removeByName('logoArquivo')
    app.save(col)
  },
)
