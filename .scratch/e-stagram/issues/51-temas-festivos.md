# 51 — Temas de datas festivas (desenho aprovado em 23/12/2026)

**Status (23/12/2026): cores e layout APROVADOS pelo dono** (anexos `e-Stagram_Festivos.html/.css/_UI-UX.md`, paletas idênticas às de `festivos.json`). 51a, 51b, 51c e 51d implementados (Android: testes 290/0, lint e assemble ok; falta instalar para validar no aparelho). **Migration do 51b NÃO aplicada na produção** (só testada em transação revertida); a web trata a função ausente como "sem exceções" e segue o calendário do código.

## Produto (rodadas Q1 a Q20, todas aceitas)
- Cores mais decoração leve (banner dispensável e emoji ao lado do logotipo), sem animação de fundo; vale dentro do app e na tela de login (não no ícone do app); cada tema tem versão clara e escura.
- Preferência "Temas festivos" (padrão ligada, só no aparelho) em Preferências (`/configuracoes`, web) e no perfil (Android). "Hoje" é sempre a data de Brasília.
- Datas: Natal 20–25/12 🎄 "Feliz Natal!"; Ano Novo 28/12–01/01 🎆 "Feliz Ano Novo!"; Páscoa sábado a segunda 🐣 "Feliz Páscoa!" (sem Sexta-feira Santa); Dia das Mães sexta a domingo (2º domingo de maio) 🌷; Dia dos Pais sexta a domingo (2º domingo de agosto) 👔; Dia das Crianças 12/10 🎈; Dia do Trabalhador 01/05 🛠️ (sem banner); Festa Junina 24/06 🌽 (sem banner). Halloween e Carnaval fora. Nenhuma data da empresa no código (o admin cria extras).
- Sobreposição: o extra do admin vence; entre duas datas padrão vale a que começou por último (hoje nenhuma se sobrepõe, o teste garante).
- O que muda: degradês da marca, fundo, borda em degradê, logotipo, links, anel de foco e o novo token `accent.destaque` (aba ativa e selo). **Nunca** muda: botão primário, erro, sucesso, "Excluir", texto.
- Banner só no feed (Início), dispensável por data e por aparelho; extras só mostram banner se o admin preencheu o texto; texto fixo, sem nome de pessoa.
- Admin: aba "Temas" (2FA e auditoria): desligar uma data padrão neste ano; criar extras (nome ≤ 40, saudação ≤ 60 em texto puro, janela ≤ 14 dias, início nunca no passado, no máximo 24 extras, só paletas aprovadas, sem cor livre); "Ver agora" local ao navegador, sem salvar.
- Atualização: web com cache de até 5 min; Android ao abrir e a cada 6 h em primeiro plano; offline usa o último valor guardado (senão o calendário do código); login usa só o calendário do código (limitação conhecida: "desligar" do admin não afeta o login); versões antigas ignoram o tema.

## Técnico
- Fonte canônica: `packages/design-tokens/festivos.json` (datas e paletas) e `tokens.json` (novo token `accent.destaque`, igual ao link por padrão). `npm run build` gera `dist/festivos.css` (`:root[data-festivo="id"]`, claro/escuro/sistema), `dist/Festivos.kt`, `dist/festivos.generated.ts` e `dist/festivos-casos.json` (janelas de 2026 a 2035). Nunca editar `dist` à mão.
- `scripts/calendario.mjs` é a implementação de referência (Páscoa de Meeus, n-ésimo domingo, janelas, `festivoDoDia`). Web (51c) e Android (51d) reimplementam e conferem contra `festivos-casos.json`.
- Banco (51b): só exceções (datas desligadas por ano e extras), em tabelas fechadas atrás de funções `security definer` com `set search_path = ''`, RLS e testes em transação revertida. Tema como atributo `data-festivo` em `<html>`, definido por script embutido antes da primeira pintura.

## Tickets
- **51a** (feito): calendário, paletas, testes (contraste de cada par em claro e escuro, tons da borda ≥ 3:1, link/destaque/foco fora da família do vermelho de erro, nada de botão/erro/sucesso nas paletas, datas de Páscoa/Mães/Pais 2026–2035, bordas das janelas, sem sobreposição) e prévia. **Parada obrigatória para aprovação das cores.**
- **51b**: banco (tabelas de exceções, funções, RLS, testes). Só aplicar na produção quando o dono pedir.
- **51c**: web (atributo `data-festivo`, banner, preferência, aba Temas do admin, "Ver agora").
- **51d**: Android (paleta aplicada ao `LocalCores`, banner, preferência, aba Temas).

## Layout aprovado (anexos do dono, 23/12/2026)
- Ornamento vetorial de 28 px ao lado do logotipo (nenhum no "padrão"); faixa escura `linear-gradient(108deg,#141827,noite)` nos dois modos com eyebrow "GRUPO CRIAR", saudação, texto de apoio (`apoio` em `festivos.json`), ilustração animada (flutua/brilha 2 ciclos; `prefers-reduced-motion` desliga) e botão de dispensar de 44 px; "Mostrar saudação de X" restaura. Trabalhador e Junina: só ornamento, sem faixa.
- Chave de dispensa: `estagram-festivo-dispensa:<conta>:<festa>:<ano de início>` (vale também em 1º de janeiro). A arte (`arte.mjs`) é gerada para TS, Kotlin e CSS a partir da mesma fonte; o `<html>` recebe `data-festivo` do servidor (calendário do código) e o script do `<head>` o remove se a pessoa desligou os temas no aparelho.
- Web: `features/festivos/` (ProvedorFestivo recalcula à virada do dia e ao voltar à aba, relê exceções a cada 5 min; FaixaFestiva; PreferenciaFestivos; GerirTemas; admin-acoes), rota de prévia `/temas-previa?data=AAAA-MM-DD` (só dev/PREVIEW_UI), aba `/admin/temas`.
- Banco (51b): `festivo_desligado`, `festivo_extra` (RLS ligada, sem política, sem privilégio), `festivo_excecoes()` (membro ativo), `admin_festivo_desligar`, `admin_festivo_extra_criar`, `admin_festivo_extra_remover` (admin com 2FA, limite por minuto, auditoria `festivo_*`). Teste: `supabase/tests/temas_festivos.test.sql`.
- Android (51d): `festivos/` (CalendarioFestivo = mesma regra da web, conferido contra `festivos-casos.json`; ControleFestivo: preferência do aparelho, dispensa por conta/data/ano, exceções guardadas e relidas a cada 6 h, prévia local do admin), `ui/ArteFestiva.kt` (desenho dos nós de arte com `PathParser` e animação limitada, quadro final com "Remover animações"), `ui/FaixaFestiva.kt`, ornamento em `Marca.kt`, `Cores.accentDestaque` + paleta por `comPaleta`, preferência em Configurações > Aparência, aba "Temas" em `TelaAdmin` (`ui/TelaAdminTemas.kt`). Cores literais só na faixa (cores da ilustração aprovadas, iguais nos dois modos).
