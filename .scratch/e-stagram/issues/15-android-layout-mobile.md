# 15 — Android: layout mobile conforme a prancha e o documento UI/UX

Pedido do dono (16/12): o layout web está como o documento; o mobile não. Refeito a partir da prancha (celular à direita) e de `docs/design/UI-UX-v1.0.md`.

## O que mudou no app
- **Topo** (56 dp): logotipo + "e-Stagram" (mesmo desenho da web, cores dos tokens) e **avatar** à direita; o avatar abre o menu da conta (@usuário, Ajuda, Desconectar). Saiu o texto "Sair (@usuário)".
- **Abas Seguindo / Geral** com indicador roxo; **puxar para atualizar** no lugar do botão "Atualizar".
- **Caixa "O que você quer compartilhar?"** (avatar + campo com contorno em degradê + ícone de imagem) no topo do feed.
- **Cartão de post**: avatar de iniciais em degradê, `@usuario` em destaque, cargo · tempo · editado, texto, **grade de imagens** (1, 2, 3 com a primeira alta, 4 em 2×2; regra igual à da web) e contagens de curtidas e comentários com os mesmos ícones da web.
- **Barra inferior de 64 dp** com os cinco destinos do documento: Início, Pessoas, **Publicar** (botão roxo em destaque), Notificações, Perfil. Em Início está o feed; Perfil mostra nome, @usuário, Ajuda e Desconectar; Pessoas, Publicar e Notificações avisam "em breve" e apontam para a web.
- **Imagens dos posts**: URLs assinadas do Storage (5 min), baixadas e guardadas só em memória.
- Tokens: o gerador (`packages/design-tokens/scripts/build.mjs`) agora também emite `EstagramRadius` e `EstagramBrand` (degradê da marca, degradê do contorno, alvo de 48 dp). Nenhuma cor literal nos componentes.

## Decisões (a conferir com o dono)
- A prancha mostra sino e busca no topo e "Buscar" na barra; o documento (seção "Ajustes deliberados") unifica em cinco destinos e **não duplica o sino**. Segui o documento, que é o que a web já usa.
- A prancha mostra nome + @usuário no post; a web mostra só o @usuário (pedido anterior do dono). Segui a web.
- O menu "…" do post (editar, excluir, denunciar) não entrou: essas ações ainda não existem no app.
- Avatar com foto de perfil: ainda não; iniciais em degradê.

## Fora de escopo (próximos tickets)
Curtir e comentar, publicar, Pessoas, Notificações, Perfil completo (foto, edição, 2FA), Instants, push (FCM).

## Pronto quando
- [x] Compila, lint, testes de unidade (53), release
- [ ] Dono, no aparelho: comparar com a prancha (topo, abas, caixa, cartão, grade de imagens, barra inferior), tema claro e escuro, fonte grande, TalkBack, modo avião (imagens viram bloco neutro)
