# 18 — Android: publicar (texto, até 4 imagens, menções)

## Escopo
- Aba Publicar: texto (≤ 280 pontos de código), até 4 imagens do seletor do sistema (sem permissão de armazenamento), texto alternativo (≤ 200) e sugestão de `@usuario` ao digitar.
- Imagem: tipo real conferido (JPEG, PNG, WebP), rotação do EXIF aplicada, reduzida a 1600 px, recodificada em WebP (descarta EXIF/GPS), teto de 4 MB.
- Envio: sobe ao balde privado `posts` em `<usuário>/<post>/<posição>.webp` (caminho gerado no app) e chama `publicar_post`; se algo falhar, apaga o que subiu.
- Banco continua decidindo: limite de 30 posts/h, máx. 5 menções, 30 marcações/dia, validade das menções.

## Pronto quando
- lint e testes de unidade passam (geometria, API, ViewModel).
- Dono confere em aparelho: post só texto, com 1 e com 4 imagens, foto de câmera (girada), `@` sugerindo pessoas, limites.
