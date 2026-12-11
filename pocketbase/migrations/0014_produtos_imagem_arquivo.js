/**
 * Campo file `imagemArquivo` na coleção produtos (FRENTE B).
 * Mesmo padrão do campo `imagem` de gruposFilhos e da logo: upload nativo do
 * PocketBase, até 6 MB, imagens raster, com thumb 320px para as listagens —
 * a grade da página de categoria carrega a miniatura, não a foto inteira.
 *
 * A URL externa original permanece no campo texto `imagem` como backup e é o
 * fallback dos produtos cuja migração de download falhar.
 */
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('produtos')
    if (!col.fields.getByName('imagemArquivo')) {
      col.fields.add(
        new FileField({
          name: 'imagemArquivo',
          maxSelect: 1,
          maxSize: 6291456,
          mimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
          thumbs: ['320x0'],
        }),
      )
    }
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('produtos')
    if (col.fields.getByName('imagemArquivo')) col.fields.removeByName('imagemArquivo')
    app.save(col)
  },
)
