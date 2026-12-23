package dev.fos.web;

import dev.fos.service.CurrentUserProvider;
import dev.fos.service.GraduationRequirementService;
import dev.fos.web.dto.RequirementDtos;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Requisitos de graduação como checklist pessoal, em grupos (#196, D78; #223, D80).
 *
 * <p>Tudo aqui é da conta que chama, e de mais ninguém: o id de requisito ou de grupo de outra
 * conta responde 404, como o que não existe.
 */
@RestController
@RequestMapping("/api/graduacao/requisitos")
@Tag(name = "Graduação", description = "Meta do próximo grau e aulas registradas desde o último")
public class GraduationRequirementController {

    private final GraduationRequirementService requisitos;
    private final CurrentUserProvider currentUser;

    public GraduationRequirementController(
            GraduationRequirementService requisitos, CurrentUserProvider currentUser) {
        this.requisitos = requisitos;
        this.currentUser = currentUser;
    }

    @GetMapping
    @Operation(
            summary = "Checklist de graduação, por grupo, com o status de cada requisito",
            description =
                    "O status vem do progresso dos nós ligados; sem nó, da marcação à mão. `level` é"
                            + " a autoavaliação, e não altera o status. `label`, `done`, `total` e"
                            + " `nodeCodes` são só do grupo da home.")
    public RequirementDtos.ChecklistView checklist() {
        return requisitos.get(currentUser.currentUserId());
    }

    @PostMapping("/importar")
    @Operation(
            summary = "Cola a lista da academia: um requisito por linha, acrescentado ao fim",
            description =
                    "Com `groupId`, vai para o grupo; sem ele, cria um grupo com `label`. Linhas"
                            + " vazias e marcadores (•, -, *, 1., a)) são limpos. Acima do teto de"
                            + " itens, de grupos ou de tamanho de linha responde 400.")
    public RequirementDtos.ChecklistView importText(
            @Valid @RequestBody RequirementDtos.ImportRequest request) {
        return requisitos.importText(currentUser.currentUserId(), request);
    }

    @PatchMapping("/{id}")
    @Operation(
            summary = "Edita um requisito: texto, marcação à mão, nós ligados ou grupo",
            description = "Campo ausente fica como está. `nodeCodes` substitui os nós ligados.")
    public RequirementDtos.ChecklistView update(
            @PathVariable Long id, @Valid @RequestBody RequirementDtos.RequirementPatch patch) {
        return requisitos.update(currentUser.currentUserId(), id, patch);
    }

    @PutMapping("/{id}/nivel")
    @Operation(
            summary = "Autoavalia um requisito",
            description = "Não altera status, progresso, agenda de revisão nem streak.")
    public RequirementDtos.ChecklistView setLevel(
            @PathVariable Long id, @Valid @RequestBody RequirementDtos.LevelRequest request) {
        return requisitos.setLevel(currentUser.currentUserId(), id, request.level());
    }

    @DeleteMapping("/{id}/nivel")
    @Operation(summary = "Desfaz a autoavaliação de um requisito")
    public RequirementDtos.ChecklistView clearLevel(@PathVariable Long id) {
        return requisitos.setLevel(currentUser.currentUserId(), id, null);
    }

    @PatchMapping("/grupos/{id}")
    @Operation(summary = "Renomeia um grupo")
    public RequirementDtos.ChecklistView renameGroup(
            @PathVariable Long id, @Valid @RequestBody RequirementDtos.GroupPatch patch) {
        return requisitos.renameGroup(currentUser.currentUserId(), id, patch.label());
    }

    @PutMapping("/grupos/{id}/home")
    @Operation(summary = "Escolhe o grupo que a home usa, no lugar do atual")
    public RequirementDtos.ChecklistView useOnHome(@PathVariable Long id) {
        return requisitos.useOnHome(currentUser.currentUserId(), id);
    }

    @DeleteMapping("/grupos/{id}")
    @Operation(summary = "Apaga um grupo e os requisitos dele; nós e progresso não são tocados")
    public RequirementDtos.ChecklistView deleteGroup(@PathVariable Long id) {
        return requisitos.deleteGroup(currentUser.currentUserId(), id);
    }

    @PutMapping("/ordem")
    @Operation(summary = "Reordena um grupo: todos os ids dele, cada um uma vez")
    public RequirementDtos.ChecklistView reorder(
            @Valid @RequestBody RequirementDtos.ReorderRequest request) {
        return requisitos.reorder(currentUser.currentUserId(), request.groupId(), request.ids());
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Remove um requisito")
    public RequirementDtos.ChecklistView delete(@PathVariable Long id) {
        return requisitos.delete(currentUser.currentUserId(), id);
    }

    @DeleteMapping
    @Operation(
            summary =
                    "Apaga a checklist inteira, com todos os grupos; nós e progresso não são tocados")
    public ResponseEntity<Void> deleteAll() {
        requisitos.deleteAll(currentUser.currentUserId());
        return ResponseEntity.noContent().build();
    }
}
