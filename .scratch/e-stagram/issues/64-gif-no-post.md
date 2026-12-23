# 64. GIF no post (23/12/2026)

Pedido do dono: poder incluir um GIF no post. Antes estava fora da v1; agora aprovado.

## Escolha de desenho
- **Anexar arquivo GIF** (botão Galeria). Não há busca de GIFs de serviços como Giphy/Tenor: seria terceiro recebendo o que as pessoas digitam, CSP aberta para outro domínio e dependência externa.
- O servidor **nunca guarda o GIF original**: decodifica quadro a quadro e grava um **WebP animado novo** (sem comentários, extensões nem metadados do GIF) no mesmo bucket privado `posts`, mesmo caminho `.webp` e mesmas regras de leitura. Por isso não há migration.
- Limites: entrada até 3 MB (cabe no corpo de 4 MB da ação de servidor), até 120 quadros, largura x altura x quadros até 60 milhões de pixels, saída até 3 MB (bucket aceita 5 MB), lado máximo 640 px (segunda tentativa a 400 px). Duas tentativas no máximo por causa do tempo; a página de publicar pede `maxDuration = 30`.
- O tipo é decidido pelos bytes (assinatura `GIF87a`/`GIF89a`), nunca por extensão ou `Content-Type`. SVG, PNG com nome de GIF, arquivo truncado e "assinatura sem conteúdo" são recusados.
- Um GIF vai sozinho no post (não mistura com outras imagens e não entra em enquete). O texto alternativo funciona como nas imagens.

## Entrega
- `processarGif`/`ehGif` em `features/publicar/imagem.ts` (+ testes), ação `publicar` (decisão por bytes), formulário (anexa sem passar pelo canvas, prévia animada) e `reduzir.ts` (+ testes).
- Exibição: `<img>` comum; o WebP animado anima sozinho.
- Android: **só exibe** (primeiro quadro; o carregador decodifica estático). Anexar GIF no Android e animar no feed ficam para um próximo ticket (o Android envia direto ao Storage, sem o reencode do servidor; precisa de desenho próprio).

## Limites conhecidos
- O navegador não permite pausar WebP animado em `<img>` com "movimento reduzido"; quem precisa disso não deve receber GIFs. Anotado como melhoria possível (trocar por imagem estática com botão de tocar).
- GIF muito pesado (muito ruído) pode ser recusado mesmo abaixo de 3 MB, se o WebP resultante passar de 3 MB.
