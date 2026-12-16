# Ticket 29 — Som nas figurinhas (até 3 s, só ao toque)

Decisão do dono: "3 - aceito; 4 - Aceito".

- Migration `20261216190000_figurinha_som.sql` (NÃO aplicada em produção; aguarda ordem expressa do dono).
- Identidade da figurinha = hash da imagem, ou sha256(imagem:som) quando há som; mesma combinação é guardada uma vez.
- Som: ogg/webm/m4a/mp3, ≤ 40 KB, objeto `som/<hash>.<ext>` no bucket privado `figurinhas`.
- Web: gravação com MediaRecorder (3 s, 24 kbps), permissão de microfone só em `/post/:id`.
- Android: `RECORD_AUDIO`, `audio/SomFigurinha.kt` (grava m4a/AAC 3 s; toca por MediaDataSource em memória), tela de criação com "Gravar som / Ouvir / Remover som / Criar e usar".
- Nunca toca sozinho; um som por vez.
