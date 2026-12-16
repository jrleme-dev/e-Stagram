package br.com.jrlemedev.estagram.boasvindas

/** Um passo do onboarding. Texto fixo nosso (nada vindo do servidor). */
data class Passo(val titulo: String, val texto: String)

val PASSOS_BOAS_VINDAS = listOf(
    Passo(
        "Bem-vindo ao e-Stagram",
        "Uma rede social fechada, só por convite. O feed é cronológico: você vê o que as pessoas publicaram, na ordem, sem algoritmo.",
    ),
    Passo(
        "Posts, curtidas e menções",
        "Publique até 280 caracteres e até 4 imagens. Curta, comente e marque alguém com @usuario: a pessoa marcada recebe um aviso.",
    ),
    Passo(
        "Instants",
        "Fotos tiradas na hora, enviadas a quem segue você de volta. Cada pessoa vê uma única vez e a foto some em 24 horas.",
    ),
    Passo(
        "Privacidade e avisos",
        "Só quem tem convite entra, e seu e-mail só o administrador vê. Os avisos no aparelho já funcionam na versão web e chegam ao app em breve.",
    ),
)

/** Índice do passo seguinte; no último passo devolve null (hora de concluir). */
fun proximoPasso(atual: Int, total: Int = PASSOS_BOAS_VINDAS.size): Int? = if (atual + 1 < total) atual + 1 else null
