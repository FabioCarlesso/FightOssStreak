package dev.fos.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import dev.fos.service.MobileTokens;
import java.sql.SQLException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import tools.jackson.databind.ObjectMapper;

/** O filtro roda antes do MVC, e o {@code ApiExceptionHandler} não o alcança (#224, D81). */
class BearerTokenFilterTest {

    private final MobileTokens tokens = mock(MobileTokens.class);
    private final BearerTokenFilter filter = new BearerTokenFilter(tokens, new ObjectMapper());
    private final MockHttpServletRequest request = new MockHttpServletRequest();
    private final MockHttpServletResponse response = new MockHttpServletResponse();

    BearerTokenFilterTest() {
        request.addHeader("Authorization", "Bearer t");
    }

    @Test
    @DisplayName("queda do banco é 503, nunca 401: o app não pode jogar fora um token bom")
    void anOutageDoesNotInvalidateTheToken() throws Exception {
        when(tokens.authenticate(anyString()))
                .thenThrow(new IllegalStateException(new SQLException("caiu", "57P01")));

        filter.doFilter(request, response, new MockFilterChain());

        assertThat(response.getStatus()).isEqualTo(503);
        assertThat(response.getContentAsString()).contains("banco_indisponivel");
    }

    @Test
    @DisplayName("outro erro segue adiante, sem se passar por queda do banco")
    void otherErrorsPropagate() {
        when(tokens.authenticate(anyString())).thenThrow(new IllegalStateException("defeito"));

        assertThatThrownBy(() -> filter.doFilter(request, response, new MockFilterChain()))
                .hasMessage("defeito");
    }
}
