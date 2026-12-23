package dev.fos.service;

/**
 * Grupo de requisitos inexistente — ou de outra conta. Um caso só, pelo mesmo motivo de {@link
 * RequirementNotFoundException}. Vira 404 em {@link dev.fos.web.ApiExceptionHandler}.
 */
public class RequirementGroupNotFoundException extends RuntimeException {

    public RequirementGroupNotFoundException(Long id) {
        super("Grupo não encontrado: " + id);
    }
}
