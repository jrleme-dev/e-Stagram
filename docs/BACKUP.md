# Backup do banco (plano gratuito do Supabase)

O plano gratuito não tem backup automático. O fluxo `.github/workflows/backup-banco.yml` cobre o banco toda segunda-feira (03:17 em Brasília) e quando você mandar rodar.

**O que ele faz:** exporta `public`, `auth` e `storage` (só tabelas e metadados, **não os arquivos das fotos**), sem sessões nem tokens de renovação; criptografa com a sua chave **pública** (age) e guarda como artefato do GitHub por 30 dias. Quem não tem a chave privada, inclusive quem tem acesso ao repositório, não consegue abrir.

## Configuração (uma vez, por você; nada disto passa pelo chat)

1. **Chave de criptografia**, no seu computador: instale o `age` e rode `age-keygen -o chave-backup.txt`. O arquivo tem a chave **privada** (guarde num cofre/gerenciador de senhas e uma cópia offline; sem ela os backups não abrem) e imprime a chave **pública** (`age1...`).
2. **Usuário de leitura** (recomendado, em vez da senha do `postgres`): no SQL Editor do Supabase, rode
   `create role backup_leitura login password '<senha-longa-gerada-por-voce>'; grant pg_read_all_data to backup_leitura;`
3. **String de conexão**: painel do Supabase, **Connect**, **Session pooler** (o direto é só IPv6 e o GitHub usa IPv4). O usuário fica no formato `backup_leitura.<ref-do-projeto>`. Monte: `postgresql://backup_leitura.<ref>:<senha>@<host-do-pooler>:5432/postgres`.
4. No GitHub, **Settings, Secrets and variables, Actions, New repository secret**:
   - `SUPABASE_DB_URL` = a string do passo 3;
   - `BACKUP_AGE_PUBLIC_KEY` = a chave pública `age1...` do passo 1.
5. **Actions, Backup semanal do banco, Run workflow** para testar. Deve terminar verde e mostrar o artefato `backup-banco`. Se falhar, o GitHub avisa por e-mail.

## Restaurar (num projeto novo, depois de aplicar as migrations)

1. Baixe o artefato (Actions, a execução, Artifacts) e descriptografe: `age -d -i chave-backup.txt banco-AAAAMMDD.dump.age > banco.dump`.
2. Veja o conteúdo: `pg_restore -l banco.dump`.
3. Restaure só os dados que precisa, por exemplo `pg_restore --data-only --no-owner -d "<url do projeto novo>" -n public banco.dump`. Para contas (`auth.users`, `auth.identities`) restaure também o schema `auth`, com cuidado: confira antes num projeto de teste.
4. Os arquivos (fotos de posts, Instants e avatares) **não** estão no backup. Sem eles, os posts voltam sem imagem.

## Limites e cuidados
- O artefato guarda dado pessoal (criptografado). Não baixe nem deixe a versão descriptografada em lugar compartilhado; apague depois de usar.
- Trocar a senha do `backup_leitura` ou o projeto exige atualizar o segredo `SUPABASE_DB_URL`.
- Se perder a chave privada, os backups antigos ficam inúteis: gere outro par e troque `BACKUP_AGE_PUBLIC_KEY`.
- Isto não substitui o backup do Pro (7 dias, com restauração pelo painel). Ao assinar o Pro, o fluxo pode ser mantido como segunda cópia.
