# 60. Editar comentário e resposta que aparece na hora (23/12/2026)

Pedido do dono: (1) poder editar um comentário; (2) ao responder, o comentário aparecer sozinho, sem F5.

## Edição
- Banco (`20261223190000_comentario_editar.sql`): coluna `comentario.editado_em`; `public.editar_comentario(p_id, p_texto)` (security definer, `search_path` vazio, só `authenticated`). Regras: membro ativo; só o autor (para qualquer outra pessoa, comentário removido ou post indisponível o erro é o mesmo, `comentario_nao_encontrado`); janela de 30 minutos a partir de `criado_em` (`janela_expirada`), igual ao post e fácil de mudar num só lugar; texto normalizado e validado (1 a 500, sem controle; vazio só se houver figurinha); texto igual não marca "editado"; 10 edições por minuto (`limite_comentarios`).
- Menções: `private.registrar_mencoes_comentario` passou a registrar só quem ainda não estava marcado (avisa só os novos); teto de 5 por comentário (conta todos) e 30 por dia continuam; erro desfaz a edição inteira.
- `listar_comentarios` e `listar_respostas` devolvem `editado_em` (última coluna).
- Web: botão "Editar" nos meus comentários (some após 30 min; o banco decide), editor no lugar do texto, rótulo "· editado"; ação de servidor `editarComentario`. Android: "Editar" na linha, diálogo, `· editado`.

## Aparecer sem recarregar
Web e Android já acrescentavam o comentário na tela depois de enviar; defeitos encontrados e corrigidos:
- Resposta a um comentário cujas respostas ainda não tinham sido abertas mostrava só a nova (e a abertura seguinte não buscava as outras): agora busca as existentes e mescla sem duplicar.
- Contador de comentários do post (componente de servidor) só mudava ao recarregar: web chama `router.refresh()` após enviar e excluir.
- Web, com mais páginas por carregar: o comentário novo ia para o meio da lista; agora traz o restante (até 10 páginas) e o põe no fim.
- Não foi possível reproduzir a causa exata do F5 do dono; se voltar a acontecer, anotar a tela (post ou evento) e se havia respostas.

## Fora do escopo
Histórico de versões, edição de comentário com menção sugerida por autocomplete (o editor aceita @usuario digitado), edição de figurinha.
