# 54. Endereço do evento e botão "Abrir no mapa"

Pedido do dono em 23/12/2026: "incluir a localização do local" nos eventos. Decisões aprovadas (perguntas de 23/12):
- **Endereço opcional** em texto, de 5 a 200 caracteres, uma linha, sem caractere de controle nem inversão de leitura. Fica ao lado do `local` (que continua obrigatório, 2 a 120).
- **Botão "Abrir no mapa"**: o cliente monta a busca com o endereço codificado. Sem mapa embutido, sem coordenadas, sem chave de API, sem serviço de terceiros carregado na página.
- **Só no detalhe do evento** (web e app). Não vai no cartão do feed, no `.ics`/calendário nem gera aviso.

## Banco (`20261223150000_evento_endereco.sql`)
- `evento.endereco text` com check 5..200; `grant select (endereco)` a `authenticated` (escrita só pelas funções).
- `private.evento_campos(..., p_endereco)`: apara, vazio vira nulo, valida (`endereco_invalido`).
- `evento_criar(..., p_capa, p_endereco default null)` e `evento_editar(..., p_remover_capa, p_endereco default null)`. Na edição: **nulo = manter** (apps antigos não enviam), **vazio = remover**, texto = definir.
- `evento_obter` devolve `endereco`.
- Mudar só o endereço **não** avisa quem marcou lembrete (`mudanca_em` fica intacto) e entra em `log_auditoria` (`campos`).
- Sem manutenção obrigatória (coluna opcional nova; funções recriadas com parâmetro opcional).
- Teste: `supabase/tests/evento_endereco.test.sql` (rodado na produção só em transação revertida junto com a migration; nada sobrou).

## Ordem de publicação
Aplicar a migration **antes** de publicar o web novo: o formulário sempre envia `p_endereco` (texto, vazio = sem endereço) e a função antiga não o conhece. Apps antigos seguem funcionando depois da migration.

## Web / Android
- Web: campo "Endereço (opcional)" no formulário; no detalhe, linha "Onde" mostra local, endereço e link "Abrir no mapa" (`https://www.google.com/maps/search/?api=1&query=<endereço codificado>`, `target="_blank" rel="noopener noreferrer nofollow"`).
- Android: campo no formulário; no detalhe, botão "Abrir no mapa" tenta `geo:0,0?q=<endereço>` (app de mapas da pessoa) e, sem app, abre o mesmo link https; aviso em português se nada abrir.
- Valor vindo do banco é revalidado no cliente (`enderecoSeguro`); se inválido, o endereço não aparece.

## Pendente
Aplicar a migration e publicar quando o dono pedir (com manutenção ligada/desligada e boletim registrado).
