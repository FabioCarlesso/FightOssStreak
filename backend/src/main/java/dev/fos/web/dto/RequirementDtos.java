package dev.fos.web.dto;

import dev.fos.model.ProgressStatus;
import dev.fos.model.RequirementLevel;
import dev.fos.model.RequirementStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * Requisitos de graduação como checklist pessoal, em grupos por grau (#196, D78; #223, D80).
 *
 * <p>O texto é o que a academia de quem usa entregou, colado pela própria pessoa: dado da conta,
 * nunca currículo (D11).
 */
public final class RequirementDtos {

    private RequirementDtos() {}

    /** Teto do texto colado de uma vez: barra colar um manual inteiro, não uma lista de grau. */
    public static final int MAX_PASTE_LENGTH = 8000;

    /**
     * Colar a lista: um requisito por linha. Linhas vazias e marcadores ({@code •}, {@code -},
     * {@code *}, {@code 1.}, {@code a)}) são limpos no servidor.
     *
     * @param groupId grupo que recebe os requisitos, ao fim dele; ausente cria um grupo novo
     * @param label nome do grupo novo ("branca 2º grau"), obrigatório sem {@code groupId}; com
     *     {@code groupId} é ignorado
     */
    public record ImportRequest(
            Long groupId,
            @Size(max = 60) String label,
            @NotBlank @Size(max = MAX_PASTE_LENGTH) String text) {}

    public record GroupPatch(@NotBlank @Size(max = 60) String label) {}

    public record LevelRequest(@NotNull RequirementLevel level) {}

    /**
     * Edição parcial de um requisito: campo ausente fica como está.
     *
     * @param nodeCodes nós ligados, em substituição aos atuais; a lista vazia desliga todos. Só é
     *     gravada quando a pessoa confirma: a sugestão vive na tela, e nunca vira vínculo sozinha
     * @param manualDone marcação à mão; só tem efeito no requisito sem nó
     * @param groupId grupo para onde o requisito vai, ao fim dele
     */
    public record RequirementPatch(
            @Size(min = 1, max = 200) String text,
            Boolean manualDone,
            @Size(max = 10) List<@NotBlank String> nodeCodes,
            Long groupId) {}

    /** A ordem nova de um grupo: todos os ids dele, cada um uma vez. */
    public record ReorderRequest(
            @NotNull Long groupId, @NotNull @Size(max = 200) List<@NotNull Long> ids) {}

    public record LinkedNodeView(String code, String title, ProgressStatus status) {}

    /**
     * @param status derivado do progresso dos nós ligados; só o requisito sem nó usa a marcação à
     *     mão
     * @param manualDone a marcação gravada, para a tela mostrar o estado do controle
     * @param level autoavaliação da pessoa, nula sem avaliação; não altera {@code status}
     */
    public record RequirementView(
            Long id,
            int order,
            String text,
            RequirementStatus status,
            boolean manualDone,
            RequirementLevel level,
            List<LinkedNodeView> nodes) {}

    /**
     * @param label nulo só no grupo vindo de checklist antiga sem rótulo
     * @param onHome se é este o grupo que a home usa; é sempre um só
     */
    public record RequirementGroupView(
            Long id,
            String label,
            boolean onHome,
            List<RequirementView> items,
            int done,
            int total) {}

    /**
     * A checklist inteira, com todos os grupos. Sem checklist, {@code groups} vem vazio.
     *
     * <p>{@code label}, {@code done}, {@code total} e {@code nodeCodes} são <b>só do grupo da
     * home</b> (D80), que é quem os lê.
     *
     * @param nodeCodes nós ligados do grupo da home, sem repetir — é o que marca a agenda e dá
     *     preferência no "Continuar", sem reordenar o SRS
     */
    public record ChecklistView(
            List<RequirementGroupView> groups,
            String label,
            int done,
            int total,
            List<String> nodeCodes) {}
}
