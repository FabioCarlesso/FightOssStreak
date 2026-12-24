package dev.fos.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.SQLException;
import java.sql.SQLTransientConnectionException;
import org.hibernate.TransactionException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.orm.jpa.JpaSystemException;

/** As cadeias são as que o log de produção e a reprodução local da #224 mostraram. */
class DatabaseOutageTest {

    @ParameterizedTest
    @ValueSource(strings = {"57P01", "57P03", "08006", "08001"})
    @DisplayName("servidor parando, subindo ou inalcançável é queda do banco")
    void connectionStatesAreAnOutage(String state) {
        assertThat(DatabaseOutage.isCause(new RuntimeException(new SQLException("caiu", state))))
                .isTrue();
    }

    @Test
    @DisplayName("o rollback que falha por conexão fechada encobre a causa, e ainda é queda")
    void aFailedRollbackIsAnOutage() {
        assertThat(
                        DatabaseOutage.isCause(
                                new JpaSystemException(
                                        new TransactionException(
                                                "Unable to rollback against JDBC Connection",
                                                new SQLException("Connection is closed")))))
                .isTrue();
    }

    @Test
    @DisplayName("pool sem conexão a tempo é queda")
    void poolTimeoutIsAnOutage() {
        assertThat(DatabaseOutage.isCause(new SQLTransientConnectionException("timeout"))).isTrue();
    }

    @Test
    @DisplayName("erro da própria consulta continua sendo defeito nosso")
    void queryErrorsAreNotAnOutage() {
        assertThat(DatabaseOutage.isCause(new SQLException("duplicada", "23505"))).isFalse();
        assertThat(DatabaseOutage.isCause(new SQLException("sem estado"))).isFalse();
        assertThat(
                        DatabaseOutage.isCause(
                                new TransactionException(
                                        "commit", new SQLException("duplicada", "23505"))))
                .isFalse();
        assertThat(DatabaseOutage.isCause(new IllegalStateException("x"))).isFalse();
    }
}
