package dev.fos.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * Um grupo de requisitos da conta, quase sempre um grau (#223, D80). Os itens são {@link
 * GraduationRequirement}.
 *
 * <p>Um grupo por conta é o da home ({@code onHome}): é dele que saem a marca "próximo grau" da
 * agenda e a preferência do <i>Continuar</i>. Com todos os graus ligados à árvore, somar os grupos
 * marcaria quase toda a agenda, e a marca deixaria de informar.
 */
@Entity
@Table(name = "graduation_group")
public class GraduationGroup {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    /** Nulo só no grupo que a migration trouxe de uma checklist sem rótulo. */
    @Column private String label;

    @Column(name = "order_index", nullable = false)
    private int orderIndex;

    @Column(name = "on_home", nullable = false)
    private boolean onHome;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected GraduationGroup() {
        // JPA
    }

    public GraduationGroup(
            Long userId, String label, int orderIndex, boolean onHome, Instant createdAt) {
        this.userId = userId;
        this.label = label;
        this.orderIndex = orderIndex;
        this.onHome = onHome;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public String getLabel() {
        return label;
    }

    public void setLabel(String label) {
        this.label = label;
    }

    public int getOrderIndex() {
        return orderIndex;
    }

    public boolean isOnHome() {
        return onHome;
    }

    public void setOnHome(boolean onHome) {
        this.onHome = onHome;
    }
}
