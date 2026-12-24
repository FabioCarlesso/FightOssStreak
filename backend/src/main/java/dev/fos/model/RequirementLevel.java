package dev.fos.model;

/**
 * O que a própria pessoa diz de um requisito (#223, D80). Sem avaliação é {@code null}, e não
 * {@link #NUNCA_VI}: não ter respondido não é ter dito que nunca viu.
 *
 * <p>É informação para quem escreveu, e só: não entra no status derivado, no SRS, no desbloqueio
 * nem no streak.
 */
public enum RequirementLevel {
    NUNCA_VI,
    MAIS_OU_MENOS,
    ENTENDO,
    APLICO
}
