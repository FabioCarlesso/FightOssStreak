import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createApiClient } from './index.ts';

/** O que o cliente pediu ao `fetch`, para conferir cabeçalho e credencial sem rede. */
interface Chamada {
  readonly url: string;
  readonly init: RequestInit;
}

function fetchFalso(chamadas: Chamada[], corpo: unknown = {}) {
  return ((url: string, init: RequestInit) => {
    chamadas.push({ url, init });
    return Promise.resolve(
      new Response(JSON.stringify(corpo), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  }) as unknown as typeof globalThis.fetch;
}

function respostaFixa(status: number, corpo: unknown) {
  return (() =>
    Promise.resolve(
      new Response(JSON.stringify(corpo), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
    )) as unknown as typeof globalThis.fetch;
}

function cabecalhos(chamada: Chamada): Record<string, string> {
  return chamada.init.headers as Record<string, string>;
}

describe('transporte do api-client', () => {
  it('com token, manda Authorization Bearer e nenhum cookie (D68)', async () => {
    const chamadas: Chamada[] = [];
    const api = createApiClient({
      fetch: fetchFalso(chamadas),
      // Assíncrono de propósito: é assim que o `expo-secure-store` devolve o token.
      accessToken: () => Promise.resolve('token-do-aparelho'),
    });

    await api.getStreak();

    assert.equal(cabecalhos(chamadas[0])['Authorization'], 'Bearer token-do-aparelho');
    assert.equal(chamadas[0].init.credentials, 'omit');
  });

  it('com token, escrita não procura CSRF: o backend dispensa quem manda o cabeçalho', async () => {
    const chamadas: Chamada[] = [];
    const api = createApiClient({ fetch: fetchFalso(chamadas), accessToken: () => 't' });

    await api.mobileLogout().catch(() => undefined);

    assert.equal(cabecalhos(chamadas[0])['X-XSRF-TOKEN'], undefined);
    assert.equal(chamadas[0].init.method, 'POST');
  });

  it('sem token — a web —, segue na sessão por cookie e sem Authorization', async () => {
    const chamadas: Chamada[] = [];
    const api = createApiClient({ fetch: fetchFalso(chamadas) });

    await api.getStreak();

    assert.equal(cabecalhos(chamadas[0])['Authorization'], undefined);
    assert.equal(chamadas[0].init.credentials, 'same-origin');
  });

  it('token nulo (ainda sem login) cai no caminho sem cabeçalho', async () => {
    const chamadas: Chamada[] = [];
    const api = createApiClient({
      fetch: fetchFalso(chamadas, { token: 'novo' }),
      baseUrl: 'https://fos.example.test/',
      accessToken: () => null,
    });

    const resposta = await api.mobileLoginWithPassword('aluno@example.test', 'senha-longa-12');

    assert.equal(resposta.token, 'novo');
    assert.equal(chamadas[0].url, 'https://fos.example.test/api/mobile/auth/senha');
    assert.equal(cabecalhos(chamadas[0])['Authorization'], undefined);
    assert.deepEqual(JSON.parse(chamadas[0].init.body as string), {
      email: 'aluno@example.test',
      senha: 'senha-longa-12',
    });
  });

  it('token velho no aparelho não vai nas rotas de entrar nem na versão mínima', async () => {
    const chamadas: Chamada[] = [];
    const api = createApiClient({ fetch: fetchFalso(chamadas), accessToken: () => 'vencido' });

    await api.mobileLoginWithPassword('aluno@example.test', 'senha-longa-12');
    await api.mobileLoginWithGoogle('id-token');
    await api.mobileLoginWithApple({ identityToken: 'x', nonce: 'n' });
    await api.getAppVersion();
    await api.getAuthProviders();

    for (const chamada of chamadas) {
      assert.equal(cabecalhos(chamada)['Authorization'], undefined, chamada.url);
    }
  });

  it('sair leva o token: é ele que o backend revoga', async () => {
    const chamadas: Chamada[] = [];
    const api = createApiClient({ fetch: fetchFalso(chamadas), accessToken: () => 'este' });

    await api.mobileLogout();

    assert.equal(cabecalhos(chamadas[0])['Authorization'], 'Bearer este');
  });

  it('sair com token vencido ou revogado (401) resolve: o aparelho já está fora', async () => {
    const api = createApiClient({
      fetch: respostaFixa(401, { error: 'token_invalido', message: 'Token do app vencido.' }),
      accessToken: () => 'vencido',
    });

    await api.mobileLogout();
  });

  it('sair com outro erro do servidor ainda rejeita', async () => {
    const api = createApiClient({
      fetch: respostaFixa(500, { error: 'erro_interno', message: 'Falhou.' }),
      accessToken: () => 'este',
    });

    await assert.rejects(api.mobileLogout(), { status: 500 });
  });
});

/** Responde a lista na ordem e repete a última; conta as chamadas e as pausas. */
function servidor(...respostas: [number, unknown][]) {
  const estado = { chamadas: 0, pausas: [] as number[] };
  const api = createApiClient({
    fetch: (() => {
      const [status, corpo] = respostas[Math.min(estado.chamadas++, respostas.length - 1)];
      return Promise.resolve(new Response(JSON.stringify(corpo), { status }));
    }) as unknown as typeof globalThis.fetch,
    wait: (ms) => {
      estado.pausas.push(ms);
      return Promise.resolve();
    },
  });
  return { api, estado };
}

const PROXY_SEM_BACKEND: [number, unknown] = [502, '<html>502 Bad Gateway</html>'];
const BANCO_CAIU: [number, unknown] = [503, { error: 'banco_indisponivel', message: 'Voltando.' }];

describe('servidor acordando (#224, D81)', () => {
  it('leitura espera o backend subir e o banco voltar', async () => {
    const { api, estado } = servidor(PROXY_SEM_BACKEND, BANCO_CAIU, [200, { current: 3 }]);

    assert.deepEqual(await api.getStreak(), { current: 3 });
    assert.equal(estado.chamadas, 3);
  });

  it('desiste com o erro depois de 40 s', async () => {
    const { api, estado } = servidor(PROXY_SEM_BACKEND);

    await assert.rejects(api.getStreak(), { status: 502 });
    assert.equal(
      estado.pausas.reduce((a, b) => a + b, 0),
      40_000,
    );
  });

  it('escrita nunca é repetida', async () => {
    for (const resposta of [PROXY_SEM_BACKEND, BANCO_CAIU]) {
      const { api, estado } = servidor(resposta, [200, {}]);

      await assert.rejects(api.savePinnedNote('M1.1', 'nota'));
      assert.equal(estado.chamadas, 1);
    }
  });

  it('erro definitivo não espera: 500 e 503 de recurso desligado', async () => {
    for (const resposta of [
      [500, { error: 'erro_interno', message: 'Falhou.' }],
      [503, { error: 'cadastro_indisponivel', message: 'Sem envio.' }],
    ] as [number, unknown][]) {
      const { api, estado } = servidor(resposta);

      await assert.rejects(api.getStreak());
      assert.equal(estado.chamadas, 1);
    }
  });
});
