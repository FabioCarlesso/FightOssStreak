package dev.fos.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.oauth2Login;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import dev.fos.model.AppUser;
import dev.fos.model.GraduationGroup;
import dev.fos.model.GraduationRequirement;
import dev.fos.model.ProgressStatus;
import dev.fos.model.UserIdentity;
import dev.fos.model.UserNodeKey;
import dev.fos.model.UserProgress;
import dev.fos.repo.AppUserRepository;
import dev.fos.repo.GraduationGroupRepository;
import dev.fos.repo.GraduationRequirementRepository;
import dev.fos.repo.NodeRepository;
import dev.fos.repo.UserIdentityRepository;
import dev.fos.repo.UserProgressRepository;
import jakarta.persistence.EntityManager;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

/**
 * Requisitos de graduação como checklist pessoal, de ponta a ponta (#196, D78; #223, D80).
 *
 * <p>O que estes testes protegem: o texto colado vira requisitos limpos e com teto; o status de
 * requisito ligado a nós muda sozinho com o progresso; e a checklist é da conta e de mais ninguém —
 * outra conta não lê, não altera e não apaga, e {@code DELETE /api/me} leva tudo.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(GraduationRequirementIntegrationTest.FixedClockConfig.class)
@Transactional
class GraduationRequirementIntegrationTest {

    @TestConfiguration
    static class FixedClockConfig {
        @Bean
        Clock clock() {
            return Clock.fixed(Instant.parse("2026-08-16T10:00:00Z"), ZoneOffset.UTC);
        }

        @Bean
        MockMvcBuilderCustomizer authenticatedByDefault() {
            return builder ->
                    builder.defaultRequest(
                            get("/").with(
                                            oauth2Login()
                                                    .clientRegistration(
                                                            ApiIntegrationTest.TEST_REGISTRATION)
                                                    .attributes(attributes ->
                                                            attributes.put(
                                                                    "sub",
                                                                    ApiIntegrationTest
                                                                            .TEST_SUBJECT)))
                                    .with(csrf()));
        }
    }

    private static final long SEEDED_USER_ID = 1L;

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserIdentityRepository identities;
    @Autowired private GraduationRequirementRepository requisitos;
    @Autowired private GraduationGroupRepository grupos;
    @Autowired private AppUserRepository contas;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private EntityManager entityManager;
    @Autowired private NodeRepository nos;
    @Autowired private UserProgressRepository progresso;

    @BeforeEach
    void prepare() {
        if (identities
                .findByProviderAndProviderSubject("google", ApiIntegrationTest.TEST_SUBJECT)
                .isEmpty()) {
            identities.save(
                    new UserIdentity(
                            SEEDED_USER_ID,
                            "google",
                            ApiIntegrationTest.TEST_SUBJECT,
                            "autor@example.test",
                            true,
                            "Autor",
                            Instant.parse("2026-08-16T09:00:00Z")));
        }
    }

    @Test
    @DisplayName("colar o texto cria um requisito por linha, sem linhas vazias e sem marcadores")
    void pastingCreatesCleanRequirements() throws Exception {
        importar(
                        "branca 2º grau",
                        "• Fuga de montada\n\n  - 2. Armlock da guarda\n1) Guarda fechada\n"
                                + "100kg: manutenção\n(3)   Tempo   de faixa\na) Comportamento")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.label").value("branca 2º grau"))
                .andExpect(jsonPath("$.total").value(6))
                .andExpect(jsonPath("$.done").value(0))
                .andExpect(jsonPath("$.groups[0].items[0].text").value("Fuga de montada"))
                .andExpect(jsonPath("$.groups[0].items[1].text").value("Armlock da guarda"))
                .andExpect(jsonPath("$.groups[0].items[2].text").value("Guarda fechada"))
                // Número sem pontuação não é marcador: "100kg" é texto.
                .andExpect(jsonPath("$.groups[0].items[3].text").value("100kg: manutenção"))
                .andExpect(jsonPath("$.groups[0].items[4].text").value("Tempo de faixa"))
                .andExpect(jsonPath("$.groups[0].items[5].text").value("Comportamento"))
                .andExpect(jsonPath("$.groups[0].items[0].status").value("PENDENTE"));

        // Colar de novo acrescenta ao fim, e não substitui: não pode apagar vínculo já confirmado.
        acrescentar(grupo(0), "Raspagem de tesoura")
                .andExpect(jsonPath("$.total").value(7))
                .andExpect(jsonPath("$.label").value("branca 2º grau"))
                .andExpect(jsonPath("$.groups[0].items[6].text").value("Raspagem de tesoura"));
    }

    @Test
    @DisplayName("texto acima do teto responde 400 com mensagem clara, e não 500")
    void overTheCapIsA400() throws Exception {
        importar("faixa fictícia", "x".repeat(201))
                .andExpect(status().isBadRequest())
                .andExpect(
                        jsonPath("$.message")
                                .value(org.hamcrest.Matchers.containsString("linha 1")));

        String sessentaEUm =
                java.util.stream.IntStream.rangeClosed(1, 61)
                        .mapToObj(i -> "Requisito " + i)
                        .collect(java.util.stream.Collectors.joining("\n"));
        importar("faixa fictícia", sessentaEUm)
                .andExpect(status().isBadRequest())
                .andExpect(
                        jsonPath("$.message")
                                .value(org.hamcrest.Matchers.containsString("até 60")));

        importar("faixa fictícia", "\n  \n - \n").andExpect(status().isBadRequest());
        importar("faixa fictícia", "y".repeat(8001)).andExpect(status().isBadRequest());
        assertThat(requisitos.countByUserId(SEEDED_USER_ID)).isZero();
    }

    @Test
    @DisplayName("o status do requisito ligado a nós muda sozinho com o progresso deles")
    void statusFollowsNodeProgress() throws Exception {
        long id = primeiroId(importar("faixa fictícia", "Etiqueta e quedas"));

        // A ligação só existe depois de confirmada: importar não liga nada.
        mockMvc.perform(get("/api/graduacao/requisitos"))
                .andExpect(jsonPath("$.groups[0].items[0].nodes").isEmpty())
                .andExpect(jsonPath("$.nodeCodes").isEmpty());

        editar(id, "{\"nodeCodes\":[\"m0.1\",\"M0.2\"]}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.groups[0].items[0].nodes[0].code").value("M0.1"))
                .andExpect(jsonPath("$.groups[0].items[0].nodes[1].code").value("M0.2"))
                .andExpect(jsonPath("$.groups[0].items[0].status").value("PENDENTE"))
                .andExpect(jsonPath("$.nodeCodes[0]").value("M0.1"));

        // Drill pela tela do nó: nó com quiz vai para IN_PROGRESS, e o requisito, para em
        // andamento.
        mockMvc.perform(
                        post("/api/nodes/M0.1/drill")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"recall\":\"OK\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/graduacao/requisitos"))
                .andExpect(jsonPath("$.groups[0].items[0].status").value("EM_ANDAMENTO"));

        // Os dois concluídos (como o quiz faria): o requisito conclui sem ação na checklist.
        concluir("M0.1");
        concluir("M0.2");
        mockMvc.perform(get("/api/graduacao/requisitos"))
                .andExpect(jsonPath("$.groups[0].items[0].status").value("CONCLUIDO"))
                .andExpect(jsonPath("$.done").value(1));

        // A marcação à mão não vale para requisito com nó: o status é do progresso.
        editar(id, "{\"manualDone\":false,\"nodeCodes\":[\"M0.1\",\"M0.3\"]}")
                .andExpect(jsonPath("$.groups[0].items[0].status").value("EM_ANDAMENTO"));
    }

    @Test
    @DisplayName("requisito sem nó se marca à mão; nó inexistente responde 400")
    void requirementWithoutNodesIsMarkedByHand() throws Exception {
        long id = primeiroId(importar("faixa fictícia", "Tempo mínimo de faixa"));

        editar(id, "{\"manualDone\":true}")
                .andExpect(jsonPath("$.groups[0].items[0].status").value("CONCLUIDO"))
                .andExpect(jsonPath("$.groups[0].items[0].manualDone").value(true));

        editar(id, "{\"nodeCodes\":[\"M99.9\"]}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Nó inexistente: M99.9"));
        editar(id, "{\"text\":\"   \"}").andExpect(status().isBadRequest());
        editar(id, "{\"text\":\"Tempo de faixa: seis meses\"}")
                .andExpect(
                        jsonPath("$.groups[0].items[0].text").value("Tempo de faixa: seis meses"));
    }

    @Test
    @DisplayName("editar normaliza o espaço como colar: sem quebra de linha e sem NBSP")
    void editingNormalizesSpaces() throws Exception {
        long id = primeiroId(importar("faixa fictícia", "Kimura"));

        editar(id, "{\"text\":\" Kimura\\nda\\u00A0guarda\\tfechada \"}")
                .andExpect(jsonPath("$.groups[0].items[0].text").value("Kimura da guarda fechada"));
        editar(id, "{\"text\":\"\\u00A0\\n\"}").andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("ligar nós apaga a marcação à mão: desligar depois não conclui sozinho")
    void linkingNodesClearsTheManualMark() throws Exception {
        long id = primeiroId(importar("faixa fictícia", "Fuga de montada"));
        editar(id, "{\"manualDone\":true}")
                .andExpect(jsonPath("$.groups[0].items[0].status").value("CONCLUIDO"));

        editar(id, "{\"nodeCodes\":[\"M0.1\"]}")
                .andExpect(jsonPath("$.groups[0].items[0].manualDone").value(false));
        editar(id, "{\"manualDone\":true}")
                .andExpect(jsonPath("$.groups[0].items[0].manualDone").value(false));

        editar(id, "{\"nodeCodes\":[]}")
                .andExpect(jsonPath("$.groups[0].items[0].status").value("PENDENTE"))
                .andExpect(jsonPath("$.groups[0].items[0].manualDone").value(false));
    }

    @Test
    @DisplayName("reordenar exige todos os ids da checklist, cada um uma vez")
    void reorderNeedsEveryIdOnce() throws Exception {
        String corpo =
                importar("faixa fictícia", "Primeiro\nSegundo\nTerceiro")
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        var itens = objectMapper.readTree(corpo).get("groups").get(0).get("items");
        long a = itens.get(0).get("id").asLong();
        long b = itens.get(1).get("id").asLong();
        long c = itens.get(2).get("id").asLong();

        ordenar(grupo(0), "[" + c + "," + a + "]").andExpect(status().isBadRequest());
        ordenar(grupo(0), "[" + c + "," + a + "," + a + "]").andExpect(status().isBadRequest());
        ordenar(grupo(0), "[" + c + "," + a + "," + b + "]")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.groups[0].items[0].text").value("Terceiro"))
                .andExpect(jsonPath("$.groups[0].items[1].text").value("Primeiro"))
                .andExpect(jsonPath("$.groups[0].items[2].text").value("Segundo"));
    }

    @Test
    @DisplayName("uma conta não lê, não altera nem apaga a checklist de outra")
    void anotherAccountsChecklistIsInvisible() throws Exception {
        Long outra =
                contas.save(AppUser.approved("outra", Instant.parse("2026-08-16T09:00:00Z")))
                        .getId();
        GraduationGroup grupoAlheio =
                grupos.save(new GraduationGroup(outra, "alheio", 0, true, Instant.now()));
        GraduationRequirement alheio =
                requisitos.save(
                        new GraduationRequirement(
                                outra,
                                grupoAlheio.getId(),
                                0,
                                "Requisito de outra conta",
                                Instant.now()));

        mockMvc.perform(get("/api/graduacao/requisitos")).andExpect(jsonPath("$.total").value(0));
        editar(alheio.getId(), "{\"manualDone\":true}")
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").value("requisito_nao_encontrado"));
        mockMvc.perform(delete("/api/graduacao/requisitos/" + alheio.getId()))
                .andExpect(status().isNotFound());
        mockMvc.perform(delete("/api/graduacao/requisitos/" + alheio.getId() + "/nivel"))
                .andExpect(status().isNotFound());
        avaliar(alheio.getId(), "APLICO").andExpect(status().isNotFound());

        long meu = primeiroId(importar("meu", "Requisito meu"));
        long g = grupoAlheio.getId();
        ordenar(g, "[" + alheio.getId() + "]").andExpect(status().isNotFound());
        ordenar(grupo(0), "[" + alheio.getId() + "]").andExpect(status().isBadRequest());
        acrescentar(g, "Intruso").andExpect(status().isNotFound());
        editar(meu, "{\"groupId\":" + g + "}").andExpect(status().isNotFound());
        renomear(g, "tomado")
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").value("grupo_nao_encontrado"));
        mockMvc.perform(put("/api/graduacao/requisitos/grupos/" + g + "/home"))
                .andExpect(status().isNotFound());
        mockMvc.perform(delete("/api/graduacao/requisitos/grupos/" + g))
                .andExpect(status().isNotFound());
        assertThat(requisitos.countByUserId(outra)).isEqualTo(1);

        assertThat(requisitos.findById(alheio.getId()))
                .get()
                .extracting(GraduationRequirement::isManualDone)
                .isEqualTo(false);
    }

    @Test
    @DisplayName("apagar um requisito, a checklist inteira e a conta")
    void deletingRequirementsAndTheAccount() throws Exception {
        long id = primeiroId(importar("branca 1º grau", "Um\nDois"));
        editar(id, "{\"nodeCodes\":[\"M0.1\"]}").andExpect(status().isOk());

        mockMvc.perform(delete("/api/graduacao/requisitos/" + id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1));
        mockMvc.perform(delete("/api/graduacao/requisitos")).andExpect(status().isNoContent());
        mockMvc.perform(get("/api/graduacao/requisitos"))
                .andExpect(jsonPath("$.total").value(0))
                .andExpect(jsonPath("$.label").doesNotExist());

        long tres = primeiroId(importar("branca 1º grau", "Três"));
        avaliar(tres, "ENTENDO").andExpect(status().isOk());
        importar("branca 2º grau", "Quatro").andExpect(status().isOk());
        mockMvc.perform(delete("/api/me")).andExpect(status().isNoContent());
        assertThat(requisitos.countByUserId(SEEDED_USER_ID)).isZero();
        assertThat(grupos.findByUserIdOrderByOrderIndexAscIdAsc(SEEDED_USER_ID)).isEmpty();
    }

    @Test
    @DisplayName("autoavaliar grava, troca e desfaz o nível, com e sem técnica ligada")
    void selfAssessmentIsSetChangedAndUndone() throws Exception {
        long id = primeiroId(importar("faixa fictícia", "Fuga de montada"));
        mockMvc.perform(get("/api/graduacao/requisitos"))
                .andExpect(jsonPath("$.groups[0].items[0].level").doesNotExist());

        for (String nivel : java.util.List.of("NUNCA_VI", "MAIS_OU_MENOS", "ENTENDO", "APLICO")) {
            avaliar(id, nivel).andExpect(status().isOk());
            mockMvc.perform(get("/api/graduacao/requisitos"))
                    .andExpect(jsonPath("$.groups[0].items[0].level").value(nivel))
                    // Dizer que aplica não conclui: o status é do progresso (D80).
                    .andExpect(jsonPath("$.groups[0].items[0].status").value("PENDENTE"))
                    .andExpect(jsonPath("$.done").value(0));
        }

        // Ligar técnica apaga a marcação à mão, mas não o que a pessoa disse que sabe.
        editar(id, "{\"nodeCodes\":[\"M0.1\"]}")
                .andExpect(jsonPath("$.groups[0].items[0].level").value("APLICO"))
                .andExpect(jsonPath("$.groups[0].items[0].status").value("PENDENTE"));

        mockMvc.perform(delete("/api/graduacao/requisitos/" + id + "/nivel"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.groups[0].items[0].level").doesNotExist());
    }

    @Test
    @DisplayName("nível inválido ou ausente responde 400, e não apaga o que estava gravado")
    void invalidLevelIsA400() throws Exception {
        long id = primeiroId(importar("faixa fictícia", "Fuga de montada"));
        avaliar(id, "ENTENDO").andExpect(status().isOk());

        avaliar(id, "DOMINO").andExpect(status().isBadRequest());
        mockMvc.perform(
                        put("/api/graduacao/requisitos/" + id + "/nivel")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/graduacao/requisitos"))
                .andExpect(jsonPath("$.groups[0].items[0].level").value("ENTENDO"));
    }

    @Test
    @DisplayName("autoavaliar não altera drill_log, progresso, agenda de revisão nem streak")
    void selfAssessmentTouchesNothingElse() throws Exception {
        long id = primeiroId(importar("faixa fictícia", "Etiqueta"));
        editar(id, "{\"nodeCodes\":[\"M0.1\",\"M0.2\"]}").andExpect(status().isOk());
        // Com um drill registrado, para a comparação não ser entre dois vazios.
        mockMvc.perform(
                        post("/api/nodes/M0.1/drill")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"recall\":\"OK\"}"))
                .andExpect(status().isOk());
        String antes = retratoDoTreino();

        for (String nivel : java.util.List.of("APLICO", "NUNCA_VI")) {
            avaliar(id, nivel).andExpect(status().isOk());
            assertThat(retratoDoTreino()).isEqualTo(antes);
        }
        mockMvc.perform(delete("/api/graduacao/requisitos/" + id + "/nivel"))
                .andExpect(status().isOk());
        assertThat(retratoDoTreino()).isEqualTo(antes);
    }

    /** As linhas gravadas de treino e o que as telas leem delas. */
    private String retratoDoTreino() throws Exception {
        entityManager.flush();
        StringBuilder retrato = new StringBuilder();
        for (String tabela :
                java.util.List.of("drill_log", "user_progress", "srs_review", "streak_freeze")) {
            retrato.append(tabela).append(jdbc.queryForList("SELECT * FROM " + tabela));
        }
        for (String rota :
                java.util.List.of("/api/streak", "/api/reviews/today", "/api/curriculum/tree")) {
            retrato.append(
                    mockMvc.perform(get(rota))
                            .andExpect(status().isOk())
                            .andReturn()
                            .getResponse()
                            .getContentAsString());
        }
        return retrato.toString();
    }

    @Test
    @DisplayName("vários grupos: cada um com sua ordem, e mover leva vínculo e nível junto")
    void groupsAndMoving() throws Exception {
        long id = primeiroId(importar("branca 1º grau", "Um\nDois"));
        importar("branca 2º grau", "Três")
                .andExpect(jsonPath("$.groups.length()").value(2))
                .andExpect(jsonPath("$.groups[1].label").value("branca 2º grau"));
        editar(id, "{\"nodeCodes\":[\"M0.1\"]}").andExpect(status().isOk());
        avaliar(id, "ENTENDO").andExpect(status().isOk());

        editar(id, "{\"groupId\":" + grupo(1) + "}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.groups[0].total").value(1))
                .andExpect(jsonPath("$.groups[0].items[0].text").value("Dois"))
                .andExpect(jsonPath("$.groups[1].items[1].text").value("Um"))
                .andExpect(jsonPath("$.groups[1].items[1].level").value("ENTENDO"))
                .andExpect(jsonPath("$.groups[1].items[1].nodes[0].code").value("M0.1"));

        // Nome vazio e repetido são recusados; o próprio nome, com outra caixa, não.
        importar("", "Sem grupo").andExpect(status().isBadRequest());
        importar("BRANCA 1º grau", "Repetido").andExpect(status().isBadRequest());
        renomear(grupo(0), "branca 2º grau").andExpect(status().isBadRequest());
        renomear(grupo(0), " Branca  1º grau ")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.groups[0].label").value("Branca 1º grau"));
    }

    @Test
    @DisplayName("a home usa um grupo só, e apagar o escolhido passa a vez ao primeiro que sobra")
    void onlyOneGroupFeedsTheHome() throws Exception {
        long um = primeiroId(importar("branca 1º grau", "Um"));
        editar(um, "{\"nodeCodes\":[\"M0.1\"]}").andExpect(status().isOk());
        importar("branca 2º grau", "Dois\nTrês")
                .andExpect(jsonPath("$.label").value("branca 1º grau"))
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.nodeCodes[0]").value("M0.1"));

        long segundo = grupo(1);
        mockMvc.perform(put("/api/graduacao/requisitos/grupos/" + segundo + "/home"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.groups[0].onHome").value(false))
                .andExpect(jsonPath("$.groups[1].onHome").value(true))
                .andExpect(jsonPath("$.label").value("branca 2º grau"))
                .andExpect(jsonPath("$.total").value(2))
                .andExpect(jsonPath("$.nodeCodes").isEmpty());

        mockMvc.perform(delete("/api/graduacao/requisitos/grupos/" + segundo))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.groups.length()").value(1))
                .andExpect(jsonPath("$.groups[0].onHome").value(true))
                .andExpect(jsonPath("$.nodeCodes[0]").value("M0.1"));
        assertThat(requisitos.countByUserId(SEEDED_USER_ID)).isEqualTo(1);
    }

    @Test
    @DisplayName("os tetos: 60 por grupo, inclusive ao mover, e 10 grupos por conta")
    void capsPerGroupAndPerAccount() throws Exception {
        String sessenta =
                java.util.stream.IntStream.rangeClosed(1, 60)
                        .mapToObj(i -> "Requisito " + i)
                        .collect(java.util.stream.Collectors.joining("\n"));
        importar("cheio", sessenta).andExpect(status().isOk());
        // O teto é do grupo: outro grupo cabe, e é o que faltava com vários graus.
        String corpo =
                importar("outro", "Um a mais")
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        long aMais = objectMapper.readTree(corpo).at("/groups/1/items/0/id").asLong();
        editar(aMais, "{\"groupId\":" + grupo(0) + "}")
                .andExpect(status().isBadRequest())
                .andExpect(
                        jsonPath("$.message")
                                .value(org.hamcrest.Matchers.containsString("até 60")));

        for (int i = 3; i <= 10; i++) {
            importar("grupo " + i, "x").andExpect(status().isOk());
        }
        importar("grupo 11", "x").andExpect(status().isBadRequest());
    }

    private long grupo(int posicao) throws Exception {
        String corpo =
                mockMvc.perform(get("/api/graduacao/requisitos"))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        return objectMapper.readTree(corpo).get("groups").get(posicao).get("id").asLong();
    }

    private org.springframework.test.web.servlet.ResultActions acrescentar(long grupo, String texto)
            throws Exception {
        return mockMvc.perform(
                post("/api/graduacao/requisitos/importar")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(
                                objectMapper.writeValueAsString(
                                        java.util.Map.of("groupId", grupo, "text", texto))));
    }

    private org.springframework.test.web.servlet.ResultActions avaliar(long id, String nivel)
            throws Exception {
        return mockMvc.perform(
                put("/api/graduacao/requisitos/" + id + "/nivel")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"level\":\"" + nivel + "\"}"));
    }

    private org.springframework.test.web.servlet.ResultActions renomear(long id, String nome)
            throws Exception {
        return mockMvc.perform(
                patch("/api/graduacao/requisitos/grupos/" + id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(java.util.Map.of("label", nome))));
    }

    private org.springframework.test.web.servlet.ResultActions importar(String label, String texto)
            throws Exception {
        return mockMvc.perform(
                post("/api/graduacao/requisitos/importar")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(
                                objectMapper.writeValueAsString(
                                        java.util.Map.of("label", label, "text", texto))));
    }

    private org.springframework.test.web.servlet.ResultActions editar(long id, String corpo)
            throws Exception {
        return mockMvc.perform(
                patch("/api/graduacao/requisitos/" + id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(corpo));
    }

    private org.springframework.test.web.servlet.ResultActions ordenar(long grupo, String ids)
            throws Exception {
        return mockMvc.perform(
                put("/api/graduacao/requisitos/ordem")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"groupId\":" + grupo + ",\"ids\":" + ids + "}"));
    }

    private long primeiroId(org.springframework.test.web.servlet.ResultActions resultado)
            throws Exception {
        String corpo = resultado.andReturn().getResponse().getContentAsString();
        return objectMapper
                .readTree(corpo)
                .get("groups")
                .get(0)
                .get("items")
                .get(0)
                .get("id")
                .asLong();
    }

    private void concluir(String codigo) {
        Long nodeId = nos.findByCode(codigo).orElseThrow().getId();
        UserNodeKey chave = new UserNodeKey(SEEDED_USER_ID, nodeId);
        UserProgress registro =
                progresso
                        .findById(chave)
                        .orElseGet(() ->
                                new UserProgress(
                                        chave,
                                        ProgressStatus.COMPLETED,
                                        Instant.parse("2026-08-16T10:00:00Z")));
        registro.setStatus(ProgressStatus.COMPLETED);
        progresso.save(registro);
    }
}
