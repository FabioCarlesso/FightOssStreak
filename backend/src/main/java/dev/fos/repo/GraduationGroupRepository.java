package dev.fos.repo;

import dev.fos.model.GraduationGroup;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

/** Grupos de requisitos de graduação (#223, D80). Toda leitura é recortada pela conta. */
public interface GraduationGroupRepository extends JpaRepository<GraduationGroup, Long> {

    List<GraduationGroup> findByUserIdOrderByOrderIndexAscIdAsc(Long userId);

    /** Pela conta junto: grupo de outra conta é "não encontrado", e não "proibido". */
    Optional<GraduationGroup> findByIdAndUserId(Long id, Long userId);

    void deleteByUserId(Long userId);
}
