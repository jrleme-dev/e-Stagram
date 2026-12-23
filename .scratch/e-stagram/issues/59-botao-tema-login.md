# 59. Botão de tema da tela de login (23/12/2026)

Problema: o clique caía fora do botão (difícil trocar entre claro e escuro).
- **Web**: o conteúdo ao lado (`authConteudo`, com animação de entrada) forma uma camada própria e, vindo depois na ordem do HTML, ficava por cima do botão absoluto, principalmente no celular (onde o conteúdo ocupa a largura toda). Correção: `z-index` no `.authTema`; teste de regressão em `acesso-css.test.ts`.
- **Android**: o botão (Box) ficava sob a coluna rolável de tela cheia, que recebia o toque. Correção: `zIndex(1f)` no botão.
