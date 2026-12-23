package dev.fos.migration;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

/**
 * A V23 leva a checklist que já existe para um grupo só, sem perder nada (#223, D80).
 *
 * <p>Sem Spring: a subida da aplicação já aplica todas as migrations de uma vez, com as tabelas
 * vazias, e o que importa aqui é o que a V23 faz com linha gravada na V22. Listas fictícias.
 */
class GruposDeGraduacaoMigrationTest {

    @Test
    @DisplayName("checklist da V22 vira um grupo só, com ordem, vínculos e marcação à mão")
    void theExistingChecklistBecomesOneGroup() {
        DriverManagerDataSource banco =
                new DriverManagerDataSource(
                        "jdbc:h2:mem:v23;MODE=PostgreSQL;DB_CLOSE_DELAY=-1", "sa", "");
        JdbcTemplate jdbc = new JdbcTemplate(banco);
        migrar(banco, "22");

        for (int conta = 101; conta <= 104; conta++) {
            jdbc.update(
                    "INSERT INTO app_user (id, label, created_at) VALUES (?, ?, ?)",
                    conta,
                    "conta " + conta,
                    java.sql.Timestamp.valueOf("2026-06-01 10:00:00"));
        }
        // 101 tem lista com rótulo; 102, sem rótulo; 103, requisito sem linha de checklist; 104,
        // nada.
        checklist(jdbc, 101, "branca, 1º ao 4º");
        checklist(jdbc, 102, null);
        requisito(jdbc, 1, 101, 1, "Segundo", true);
        requisito(jdbc, 2, 101, 0, "Primeiro", false);
        requisito(jdbc, 3, 102, 0, "De outra conta", false);
        requisito(jdbc, 4, 103, 0, "Órfão", false);
        jdbc.update("INSERT INTO graduation_requirement_node VALUES (2, 'M0.1')");
        jdbc.update("INSERT INTO graduation_requirement_node VALUES (2, 'M0.2')");

        migrar(banco, "23");

        assertThat(
                        jdbc.queryForList(
                                "SELECT user_id, label FROM graduation_group WHERE on_home ORDER BY"
                                        + " user_id"))
                .extracting(linha -> linha.get("USER_ID"), linha -> linha.get("LABEL"))
                .containsExactly(
                        org.assertj.core.groups.Tuple.tuple(101L, "branca, 1º ao 4º"),
                        org.assertj.core.groups.Tuple.tuple(102L, null),
                        org.assertj.core.groups.Tuple.tuple(103L, null));

        List<Map<String, Object>> itens =
                jdbc.queryForList(
                        "SELECT r.text, r.manual_done, r.self_level FROM graduation_requirement r"
                                + " JOIN graduation_group g ON g.id = r.group_id AND g.user_id ="
                                + " r.user_id WHERE r.user_id = 101 ORDER BY r.order_index");
        assertThat(itens)
                .extracting(linha -> linha.get("TEXT"), linha -> linha.get("MANUAL_DONE"))
                .containsExactly(
                        org.assertj.core.groups.Tuple.tuple("Primeiro", false),
                        org.assertj.core.groups.Tuple.tuple("Segundo", true));
        assertThat(itens).allSatisfy(linha -> assertThat(linha.get("SELF_LEVEL")).isNull());
        assertThat(
                        jdbc.queryForList(
                                "SELECT node_code FROM graduation_requirement_node WHERE"
                                        + " requirement_id = 2 ORDER BY node_code",
                                String.class))
                .containsExactly("M0.1", "M0.2");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM graduation_requirement", Long.class))
                .isEqualTo(4);
    }

    private static void migrar(DriverManagerDataSource banco, String ate) {
        Flyway.configure()
                .dataSource(banco)
                .locations("classpath:db/migration")
                .target(ate)
                .load()
                .migrate();
    }

    private static void checklist(JdbcTemplate jdbc, long conta, String rotulo) {
        jdbc.update(
                "INSERT INTO graduation_checklist (user_id, label, updated_at) VALUES (?, ?,"
                        + " CURRENT_TIMESTAMP)",
                conta,
                rotulo);
    }

    private static void requisito(
            JdbcTemplate jdbc, long id, long conta, int ordem, String texto, boolean feito) {
        jdbc.update(
                "INSERT INTO graduation_requirement (id, user_id, order_index, text, manual_done,"
                        + " created_at) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)",
                id,
                conta,
                ordem,
                texto,
                feito);
    }
}
