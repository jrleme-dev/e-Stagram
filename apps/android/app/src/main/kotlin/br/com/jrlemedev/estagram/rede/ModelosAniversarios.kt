package br.com.jrlemedev.estagram.rede

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/** Pessoa no cartão de aniversário do feed (`feed_posts.aniversario`): o banco já devolve só quem a pessoa pode ver (ela mesma e mútuos). */
@Serializable
data class PessoaDoCartao(val id: String, val usuario: String, val nome: String, val eu: Boolean = false)

/** Cartão de aniversário no feed Geral (ticket 69): post do sistema; `visto` é falso até a animação tocar uma vez para esta pessoa. */
@Serializable
data class CartaoAniversarioNoFeed(
    val dia: String,
    val visto: Boolean = false,
    val pessoas: List<PessoaDoCartao> = emptyList(),
)
