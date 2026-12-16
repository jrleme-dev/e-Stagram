# Análise: figurinhas e figurinhas com áudio (estilo WhatsApp)

Status: análise para decisão do dono. Nada implementado. Substitui o desenho do "ticket 28" (GIF com áudio).

## 1. O que o WhatsApp faz de fato
- Figurinha = imagem **WebP 512×512**, fundo transparente, até 100 KB (estática) ou 500 KB (animada, até ~10 s). Vem de um pacote ou é criada pela pessoa a partir de uma foto.
- **O WhatsApp não tem figurinha com áudio.** O que existe são mensagens de voz e vídeos curtos. Portanto "figurinha com áudio" aqui é uma função nova: figurinha + um clipe de som curto, que toca só quando a pessoa toca nela.
- GIF não tem trilha de áudio. Quem quer imagem em movimento com som usa vídeo curto (MP4/WebM). A nossa figurinha animada tem de ser WebP animado (ou GIF convertido) e o som é um arquivo separado.

## 2. Recomendação (resumo)
Fazer em **dois tickets**, nesta ordem:
1. **Figurinhas (imagem, estática ou animada)**: a pessoa cria a figurinha a partir de uma imagem sua, guarda na sua coleção e usa em comentários e respostas (e, se o dono quiser, em posts). Baixo risco, reaproveita quase toda a base atual (Storage, processamento de imagem, denúncia).
2. **Som da figurinha**: depois, como extensão: clipe de áudio ≤3 s anexado à figurinha. Risco e custo maiores; só vale se o ticket 1 for usado.

Sem biblioteca pública externa (Giphy/Tenor): são terceiros, geram rastreio de membros (LGPD) e conteúdo sem moderação. Só figurinhas criadas pelos próprios membros.

## 3. Decisões que são suas (perguntas)
1. **Onde usar**: só em comentários/respostas (recomendado: mais simples e menos abuso) ou também como "post só de figurinha"?
2. **Quem pode usar a figurinha de quem**: (a) só as minhas (recomendado para começar), (b) qualquer membro pode "guardar" a figurinha vista num comentário (como no WhatsApp), (c) biblioteca comum da empresa.
3. **Áudio**: tocar só ao toque (recomendado, nunca autoplay com som), ≤3 s, uma por figurinha. Aceita?
4. **Limite por pessoa**: 30 figurinhas na coleção (recomendado), 20 usos por hora.

## 4. Desenho técnico proposto

### 4.1 Dados e Storage (ticket 1)
- Bucket privado `figurinhas`; caminho `<perfil>/<uuid>.webp` gerado pelo servidor; URLs assinadas curtas (como as imagens de posts).
- Tabela `figurinha(id, dono_id, path, animada boolean, bytes, criado_em, removido_em)` com RLS (dono lê as suas; leitura por outros só por função/URL assinada de figurinha vista em comentário visível). Limite de 30 por dono no banco (`private.consumir_limite` + contagem em função `security definer`).
- `comentario.figurinha_id uuid null references figurinha`; comentário válido se tiver texto OU figurinha (ajustar a regra atual de 1–500 caracteres). Reuso do `listar_comentarios` devolvendo `figurinha_path`.
- Upload em duas etapas como as imagens atuais: cliente processa, envia ao Storage, chama RPC `criar_figurinha(p_id, p_path, p_animada)` que valida o objeto (tamanho, bucket, caminho do dono). Política do Storage: só o dono grava na própria pasta.

### 4.2 Processamento e formato
- **Estática**: reduzir para 512×512 (contido, transparência mantida), WebP, ≤100 KB. Reaproveita `ProcessadorImagem` (Android) e o pipeline do web; EXIF removido ao recodificar.
- **Animada**: aceitar WebP animado e GIF; limite 500 KB, ≤10 s, ≤512×512. Conversão de GIF no cliente é pesada e frágil no Android (sem biblioteca nativa); proposta: **v1 aceita só WebP animado já pronto** (apps de figurinha geram) e GIF vira "fase 2". Alternativa: converter no servidor (Edge Function com biblioteca WASM), mais complexo e é superfície de ataque (decodificar arquivo de terceiro no servidor).
- Validação no servidor (obrigatória, não só no cliente): assinatura `RIFF....WEBP`, dimensões e número de quadros pelo cabeçalho, tamanho do objeto; rejeitar o que passar do limite (proteção contra "decompression bomb": 512×512×quadros limitado a, p.ex., 100 quadros).

### 4.3 Exibição
- Web: `<img>` com URL assinada (WebP animado toca nativamente). `prefers-reduced-motion`: mostrar o 1º quadro.
- Android: minSdk 26, mas `ImageDecoder` com animação só vem no API 28. Opções: (a) adicionar Coil + `coil-gif` (dependência nova, ~poucos centenas de KB), (b) mostrar só o 1º quadro no API 26–27. Recomendo (a). Respeitar "remover animações" do sistema.
- CSP do web já permite imagens do Storage; nada novo para figurinha. Para áudio, `media-src` do Storage será necessário (ticket 2).

### 4.4 Som (ticket 2)
- Formato aceito: **Ogg Opus/ MP3/ M4A (AAC)** ≤3 s e ≤60 KB; web grava com `MediaRecorder`, Android com `MediaRecorder`/arquivo escolhido. Ou seja: a pessoa grava a própria voz ou escolhe um arquivo.
- Armazenar em `figurinhas/<perfil>/<uuid>.audio`, coluna `figurinha.audio_path`. Validação por assinatura (OggS/ID3/ftyp), duração lida no cabeçalho, limite de bytes imposto no bucket.
- Reprodução: só ao toque, nunca autoplay; botão claro de "tocar/parar", volume do sistema, nada de som ao rolar o feed. Android: `MediaPlayer` simples basta para clipes de 3 s (sem Media3, evita dependência grande). Acessibilidade: legenda/rótulo "figurinha com som, toque para ouvir".
- **Risco**: som é vetor de assédio (ruído alto, conteúdo ofensivo, voz de terceiros = dado pessoal/LGPD). Mitigações: denúncia de figurinha (já existe `denunciar`, acrescentar tipo `figurinha`), admin consegue ver/ouvir denunciada e remover (log de auditoria), figurinha de membro suspenso some, volume normalizado não é viável no servidor → aviso e limite de duração.

### 4.5 Segurança (checklist do projeto)
1. Acesso: RLS na tabela e políticas de Storage; funções definer com `search_path` vazio e execute só para `authenticated`; testes anônimo/membro/suspenso/admin e IDOR (usar figurinha de outro por id, comentar com figurinha removida).
2. Entrada: tipo real por assinatura, dimensões/quadros/duração por cabeçalho, nomes gerados pelo servidor.
3. Abuso: 30 figurinhas por pessoa, 20 criações/dia, 60 usos/min (limite no banco); `listar_*` paginados.
4. Moderação: denúncia + remoção pelo admin + log; remover figurinha mantém o comentário (some só a imagem).
5. LGPD: exclusão/anonimização da conta apaga os arquivos do bucket (incluir `figurinhas` em `listar_arquivos_membro`); áudio com voz é dado pessoal.
6. Custo: ≤500 KB × 30 × membros (algumas centenas) ≈ poucos GB no pior caso; cabe no plano atual, monitorar (Storage Free = 1 GB: **atenção**, animadas pesam).

## 5. Estimativa e ordem
| Etapa | Escopo | Esforço |
|---|---|---|
| T28a | Migration + testes SQL, criar/listar/apagar figurinha, uso em comentários (web + Android), WebP estático e animado | médio |
| T28b | Denúncia de figurinha + admin | pequeno |
| T29 | Som ≤3 s (gravar/escolher, tocar ao toque), validação, CSP `media-src` | médio |
| Depois | GIF → WebP, compartilhar/guardar figurinha de outro membro, uso em posts | opcional |

## 6. Itens que dependem de teste no aparelho
Criar figurinha pela galeria/câmera, animação no API 26–27, tocar áudio ao toque, comportamento com "remover animações" ativado.

## 7. Fora do escopo (continua fora da v1)
Vídeo longo, GIF com áudio (inexistente), biblioteca externa de GIFs, DM, áudio em posts.
