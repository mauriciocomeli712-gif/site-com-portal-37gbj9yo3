/**
 * Adiciona o campo file `imagem` à coleção gruposFilhos.
 * Mesmo padrão da logo (logoArquivo): upload nativo do PocketBase, até 2 MB, imagens.
 */
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('gruposFilhos')
    if (!col.fields.getByName('imagem')) {
      col.fields.add(
        new FileField({
          name: 'imagem',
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
    const col = app.findCollectionByNameOrId('gruposFilhos')
    if (col.fields.getByName('imagem')) col.fields.removeByName('imagem')
    app.save(col)
  },
)
