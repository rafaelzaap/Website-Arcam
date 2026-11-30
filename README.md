# ARCAM - Site da Associação dos Radioamadores de Campos dos Goytacazes

Site institucional da ARCAM desenvolvido em React com integração EmailJS.

## Catálogo remoto de imagens

O Google Drive é a origem editorial das imagens. O site consome um catálogo público somente leitura intermediado por um Google Apps Script Web App, sem credenciais de escrita no bundle React.

Pastas configuradas:

- `FotosSite/Carousel`: `1VQWYdGvs4VsAdTL_NnlpEY_ht3qtVvuY`
- `FotosSite/Memorias`: `1DwMMz5YGAM6ureYFoTSqyrHwGxcDLsSN`

Configure `REACT_APP_IMAGE_CATALOG_URL` com a URL pública do Web App. Opcionalmente, `REACT_APP_IMAGE_CATALOG_ALLOWED_HOSTS` restringe os hosts HTTPS das imagens, separados por vírgula.

O contrato usa `schemaVersion: 1` e duas coleções. Cada coleção tem `state: "success"` e `items`; uma lista vazia é uma publicação válida e não ativa fallback. Cada item contém `src`, `name`, `version`, `order` e `alt`. Respostas HTTP não-2xx, envelope `status: "error"` ou schema inválido são falhas e ativam o snapshot remoto validado dentro do TTL; depois, os manifestos locais em `public/carousel/config.json` e `public/fotos/config.json` são usados.

### Publicação do intermediário

O código do Web App está em `scripts/google-drive-catalogo.gs`. No Google Apps Script, publique como Web App executando como a conta proprietária e permita acesso anônimo somente se as imagens forem realmente públicas. Não coloque API keys, OAuth tokens ou credenciais de escrita no React. A resposta é cacheável por cinco minutos e limita cada coleção a 100 imagens e 30 MiB.

Antes de publicar a integração, valide no domínio real CORS/JSONP, redirects, `Content-Type`, quota, cache, adição, remoção e substituição de imagens. A publicação do Web App é separada do deploy do site; alterações editoriais no Drive não exigem novo build do React.

