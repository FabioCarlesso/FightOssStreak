package dev.fos.service;

import java.sql.SQLException;
import java.sql.SQLTransientConnectionException;
import org.hibernate.TransactionException;

/**
 * Reconhece a falha que é do banco ter caído, e não da consulta (#224, D81).
 *
 * <p>Em produção o Postgres é suspenso e religado pela plataforma, e a parada encerra as conexões
 * abertas. Quem estava no meio de uma consulta recebe uma exceção que, sem isto, seria um 500 de
 * defeito nosso. A diferença interessa a quem chama: leitura que caiu por isso pode ser repetida.
 */
public final class DatabaseOutage {

    private DatabaseOutage() {}

    public static boolean isCause(Throwable error) {
        for (Throwable e = error; e != null; e = e.getCause()) {
            if (e instanceof SQLTransientConnectionException) {
                // O Hikari esgotou a espera por uma conexão: o banco não voltou a tempo.
                return true;
            }
            if (e instanceof SQLException sql && isConnectionState(sql.getSQLState())) {
                return true;
            }
            // Quando a consulta morre com a conexão, o rollback falha também, e é a exceção DELE
            // que chega aqui, no lugar da original. O "Connection is closed" do Hikari não traz
            // SQLState; é a ausência dele, sob o fim da transação, que o identifica.
            if (e instanceof TransactionException
                    && e.getCause() instanceof SQLException sql
                    && sql.getSQLState() == null) {
                return true;
            }
        }
        return false;
    }

    /** Classe 08 é falha de conexão; 57P é o servidor parando, caindo ou ainda subindo. */
    private static boolean isConnectionState(String state) {
        return state != null && (state.startsWith("08") || state.startsWith("57P"));
    }
}
