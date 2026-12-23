package br.com.jrlemedev.estagram.rede

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/** A edição da Agenda dentro do post de aviso do feed Geral (`feed_posts.agenda`). Tudo vem do banco; o app só mostra. */
@Serializable
data class AvisoAgendaNoFeed(
    val id: String,
    val tipo: String,
    val data: String,
    val titulo: String,
)
