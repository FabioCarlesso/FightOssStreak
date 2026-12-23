import type {
  AccountView,
  AdminUserPage,
  AuthProviders,
  DemoSession,
  DiaryTimeline,
  DisclaimerStatus,
  GraduationView,
  NodeDetail,
  RequirementChecklist,
  ReviewAgenda,
  StreakHistory,
  StreakView,
  TreeView,
  UsageEventRequest,
} from '@fos/types';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.tsx';

/**
 * A fronteira entre a landing e o app.
 *
 * Extensão consciente da D29, pelo mesmo critério da D31: o que se testa aqui não é layout, é o
 * risco de a página pública virar caminho para dentro do app sem o aceite do aviso — o defeito mais
 * grave que este projeto pode ter (docs/produto/disclaimer.md). Junto vem a outra promessa estrutural da landing, que
 * é **não** falar com a API: era o portão que decidia a raiz, e ele depende de `GET /api/disclaimer`
 * para renderizar, então com o backend frio a primeira tela era um erro de rede.
 *
 * O cliente de API é mockado no módulo: nenhum teste toca a rede.
 */
const { apiMock } = vi.hoisted(() => ({
  apiMock: {
    getAccount: vi.fn<() => Promise<AccountView>>(),
    getDisclaimer: vi.fn<() => Promise<DisclaimerStatus>>(),
    acceptDisclaimer: vi.fn<(version: string) => Promise<DisclaimerStatus>>(),
    getStreak: vi.fn<() => Promise<StreakView>>(),
    getStreakHistory: vi.fn<() => Promise<StreakHistory>>(),
    getReviewsToday: vi.fn<() => Promise<ReviewAgenda>>(),
    getDiary: vi.fn<() => Promise<DiaryTimeline>>(),
    getGraduation: vi.fn<() => Promise<GraduationView>>(),
    getRequirements: vi.fn<() => Promise<RequirementChecklist>>(),
    getTree: vi.fn<() => Promise<TreeView>>(),
    getNode: vi.fn<(code: string) => Promise<NodeDetail>>(),
    getAuthProviders: vi.fn<() => Promise<AuthProviders>>(),
    startDemo: vi.fn<() => Promise<DemoSession>>(),
    getAdminUsers: vi.fn<() => Promise<AdminUserPage>>(),
    recordUsage: vi.fn<(event: UsageEventRequest) => Promise<void>>(),
  },
}));

vi.mock('./api/client.ts', async () => {
  const real = await vi.importActual<typeof import('@fos/api-client')>('@fos/api-client');
  return { api: apiMock, ApiError: real.ApiError };
});

const MANCHETE = /na sexta, lembra de uma/i;

function renderEm(rota: string) {
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <App />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();

  apiMock.recordUsage.mockResolvedValue(undefined);
  apiMock.getAuthProviders.mockResolvedValue({
    providers: [],
    demoEnabled: false,
  });
  apiMock.startDemo.mockResolvedValue({ destino: '/hoje', expiraEm: '2026-08-18T12:00:00Z' });

  apiMock.getAccount.mockResolvedValue({
    displayName: 'Autor',
    email: 'autor@example.test',
    provider: 'google',
    accessStatus: 'APROVADO',
    role: 'USUARIO',
  });
  apiMock.getDisclaimer.mockResolvedValue({ accepted: false, currentVersion: '2026-08' });
  apiMock.getStreak.mockResolvedValue({
    currentStreak: 3,
    longestStreak: 5,
    drilledToday: true,
    activeDaysLast30: 9,
    targetDaysLast30: 12,
    today: '2026-08-18',
    freezesPerMonth: 2,
    freezesRemaining: 2,
  });

  // O heatmap (#102) vive dentro do cartão de streak e faz a própria chamada; sem este mock a
  // home estoura ao montar, do mesmo jeito que estourava sem o do diário.
  apiMock.getStreakHistory.mockResolvedValue({ from: '2026-07-19', to: '2026-08-16', days: [] });
  apiMock.getReviewsToday.mockResolvedValue({ today: '2026-08-18', dueCount: 0, due: [] });
  // O bloco do diário na home (#114) fica ABAIXO da agenda, e é só um contador — mas ele chama a
  // API, e sem este mock a home inteira estoura ao montar.
  apiMock.getDiary.mockResolvedValue({
    from: '2026-08-01',
    to: '2026-08-31',
    sessionsInMonth: 0,
    days: [],
  });
  // O card do próximo grau (#193) fica no fim da home e só aparece com meta configurada.
  apiMock.getGraduation.mockResolvedValue({});
  apiMock.getRequirements.mockResolvedValue({ groups: [], nodeCodes: [] });
  apiMock.getTree.mockResolvedValue({
    modules: [],
    summary: { totalNodes: 46, completedNodes: 0, availableNodes: 1, lockedNodes: 45 },
  });
});

describe('rota pública', () => {
  it('a landing abre sem aceite e sem depender da API', async () => {
    renderEm('/');

    expect(await screen.findByRole('heading', { level: 1, name: MANCHETE })).toBeInTheDocument();
    // A promessa que faz a página existir: com o backend frio, ela aparece do mesmo jeito. Vale
    // também para o portão de autenticação, que entrou depois dela (#24).
    expect(apiMock.getDisclaimer).not.toHaveBeenCalled();
    expect(apiMock.getAccount).not.toHaveBeenCalled();
  });

  it('com a API fora do ar, a página aparece inteira — só sem o botão de demonstração', async () => {
    // O caso de cold start, que é o comum para quem recebe o link. A #62 acrescentou uma pergunta
    // à API; se a resposta dela virasse requisito, a landing voltaria a quebrar com backend frio.
    apiMock.getAuthProviders.mockRejectedValue(new Error('backend frio'));

    renderEm('/');

    expect(await screen.findByRole('heading', { level: 1, name: MANCHETE })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /ver sem criar conta/i })).not.toBeInTheDocument();
  });

  it('o botão de entrada leva ao login, não para dentro do conteúdo', async () => {
    renderEm('/');

    // `/entrar` e não `/hoje`: quem chega pela apresentação ainda não tem sessão, e mandá-lo para
    // dentro seria um portão sem explicação. E `/entrar` e não `/cadastrar`: só a tela de entrada
    // oferece as duas saídas — provedor externo e criar conta com senha —, e quem escolhe é a
    // pessoa.
    const entrar = await screen.findAllByRole('link', { name: /começar a revisar/i });
    expect(entrar[0]).toHaveAttribute('href', '/entrar');
  });
});

describe('acesso demonstrativo (#62)', () => {
  it('sem conta-modelo configurada, o botão não aparece', async () => {
    renderEm('/');

    await screen.findByRole('heading', { level: 1, name: MANCHETE });
    expect(screen.queryByRole('button', { name: /ver sem criar conta/i })).not.toBeInTheDocument();
  });

  it('com conta-modelo, o botão abre a sessão e entra no app', async () => {
    apiMock.getAuthProviders.mockResolvedValue({
      providers: [],
      demoEnabled: true,
    });

    renderEm('/');
    const botao = await screen.findByRole('button', { name: /ver sem criar conta/i });
    await userEvent.click(botao);

    expect(apiMock.startDemo).toHaveBeenCalledTimes(1);
    // O destino vem do servidor, e leva para dentro do app — que continua atrás do aviso, como
    // para qualquer um: o aceite do disclaimer não é copiado da conta-modelo.
    expect(await screen.findByRole('button', { name: /li e concordo/i })).toBeInTheDocument();
  });

  it('a demonstração não pula o aviso de responsabilidade', async () => {
    apiMock.getAuthProviders.mockResolvedValue({
      providers: [],
      demoEnabled: true,
    });
    apiMock.getAccount.mockResolvedValue({
      displayName: 'Visitante',
      email: undefined,
      provider: 'demo',
      accessStatus: 'APROVADO',
      role: 'USUARIO',
      demoExpiresAt: '2026-08-18T12:00:00Z',
    });

    renderEm('/');
    await userEvent.click(await screen.findByRole('button', { name: /ver sem criar conta/i }));

    expect(await screen.findByRole('button', { name: /li e concordo/i })).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('dentro do app, a faixa diz que a conta é temporária e some sozinha', async () => {
    apiMock.getDisclaimer.mockResolvedValue({
      accepted: true,
      currentVersion: '2026-08',
      acceptedVersion: '2026-08',
    });
    apiMock.getAccount.mockResolvedValue({
      displayName: 'Visitante',
      email: undefined,
      provider: 'demo',
      accessStatus: 'APROVADO',
      role: 'USUARIO',
      demoExpiresAt: '2026-08-18T12:00:00Z',
    });

    renderEm('/hoje');

    expect(await screen.findByText(/você está numa demonstração/i)).toBeInTheDocument();
    // A outra faixa de "demonstração" (D31) fala o contrário — que nada é gravado. Elas não podem
    // se confundir, e é por isso que este teste procura o texto, não a classe.
    expect(screen.queryByText(/nada é gravado no progresso/i)).not.toBeInTheDocument();
  });

  it('quem só viu a demonstração continua achando a landing na raiz', async () => {
    apiMock.getDisclaimer.mockResolvedValue({
      accepted: true,
      currentVersion: '2026-08',
      acceptedVersion: '2026-08',
    });
    apiMock.getAccount.mockResolvedValue({
      displayName: 'Visitante',
      email: undefined,
      provider: 'demo',
      accessStatus: 'APROVADO',
      role: 'USUARIO',
      demoExpiresAt: '2026-08-18T12:00:00Z',
    });

    const { unmount } = renderEm('/hoje');
    await screen.findByText(/você está numa demonstração/i);
    unmount();

    renderEm('/');

    // A apresentação é o que existe para convencer alguém a criar conta. Escondê-la de quem
    // acabou de experimentar — e que por definição ainda não tem conta — inverte a intenção.
    expect(await screen.findByRole('heading', { level: 1, name: MANCHETE })).toBeInTheDocument();
  });

  it('conta comum não vê faixa nenhuma', async () => {
    apiMock.getDisclaimer.mockResolvedValue({
      accepted: true,
      currentVersion: '2026-08',
      acceptedVersion: '2026-08',
    });

    renderEm('/hoje');

    await screen.findByRole('heading', { level: 2, name: /revise hoje/i });
    expect(screen.queryByText(/você está numa demonstração/i)).not.toBeInTheDocument();
  });
});

describe('portão de aceite', () => {
  it.each(['/hoje', '/arvore', '/no/M0.1', '/progresso', '/rota-que-nao-existe'])(
    'sem aceite, %s continua exigindo o aviso',
    async (rota) => {
      renderEm(rota);

      expect(await screen.findByRole('button', { name: /li e concordo/i })).toBeInTheDocument();
      expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    },
  );

  it('quem parou no aviso não conta como quem entrou: a raiz segue mostrando a landing', async () => {
    const { unmount } = renderEm('/hoje');
    await screen.findByRole('button', { name: /li e concordo/i });
    unmount();

    renderEm('/');
    expect(await screen.findByRole('heading', { level: 1, name: MANCHETE })).toBeInTheDocument();
  });
});

describe('visitante que já entrou', () => {
  async function entrarNoApp() {
    apiMock.getDisclaimer.mockResolvedValue({
      accepted: true,
      currentVersion: '2026-08',
      acceptedVersion: '2026-08',
    });
    const { unmount } = renderEm('/hoje');
    await screen.findByRole('heading', { level: 2, name: /revise hoje/i });
    unmount();
  }

  it('a raiz vira atalho para a agenda do dia', async () => {
    await entrarNoApp();

    renderEm('/');

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 2, name: /revise hoje/i })).toBeInTheDocument();
    });
    expect(screen.queryByRole('heading', { level: 1, name: MANCHETE })).not.toBeInTheDocument();
  });

  it('mas `?ver` traz a apresentação de volta, para o link continuar compartilhável', async () => {
    await entrarNoApp();

    renderEm('/?ver=apresentacao');

    expect(await screen.findByRole('heading', { level: 1, name: MANCHETE })).toBeInTheDocument();
  });
});

/**
 * Menu de administração (#91).
 *
 * O item existe para quem administra e não existe para quem não administra — e o menu não é o
 * portão: quem digita `/usuarios` sem ser `ADMIN` volta para a agenda em vez de encontrar uma tela
 * que só saberia dizer 403.
 */
describe('menu de administração', () => {
  beforeEach(() => {
    apiMock.getDisclaimer.mockResolvedValue({
      accepted: true,
      currentVersion: '2026-08',
      acceptedVersion: '2026-08',
    });
    apiMock.getAdminUsers.mockResolvedValue({
      items: [],
      page: 0,
      size: 20,
      total: 0,
      totalPages: 0,
    });
  });

  it('conta comum não vê o item Usuários', async () => {
    renderEm('/hoje');

    await screen.findByRole('heading', { level: 2, name: /revise hoje/i });
    expect(screen.queryByRole('link', { name: 'Usuários' })).not.toBeInTheDocument();
  });

  it('quem administra vê o item Usuários e ele leva à tela', async () => {
    apiMock.getAccount.mockResolvedValue({
      displayName: 'Dono',
      email: 'dono@example.test',
      provider: 'google',
      accessStatus: 'APROVADO',
      role: 'ADMIN',
    });

    renderEm('/hoje');

    const item = await screen.findByRole('link', { name: 'Usuários' });
    expect(item).toHaveAttribute('href', '/usuarios');

    await userEvent.click(item);
    expect(await screen.findByRole('heading', { level: 2, name: 'Usuários' })).toBeInTheDocument();
  });

  it('a rota direta devolve à agenda quem não administra', async () => {
    renderEm('/usuarios');

    expect(
      await screen.findByRole('heading', { level: 2, name: /revise hoje/i }),
    ).toBeInTheDocument();
    expect(apiMock.getAdminUsers).not.toHaveBeenCalled();
  });
});

/**
 * Entrada da sessão guiada de revisão (#47). O botão é atalho para percorrer a fila; a lista
 * continua, e em demonstração ele some — a demonstração não grava (D31).
 */
describe('botão "Revisar agora" na agenda', () => {
  const VENCIDO = {
    today: '2026-08-18',
    dueCount: 1,
    due: [{ nodeCode: 'M0.2', title: 'Quedas seguras', daysOverdue: 2 }],
  };

  beforeEach(() => {
    apiMock.getDisclaimer.mockResolvedValue({
      accepted: true,
      currentVersion: '2026-08',
      acceptedVersion: '2026-08',
    });
  });

  it('não aparece sem nada vencido', async () => {
    renderEm('/hoje');

    await screen.findByText(/nada vencido hoje/i);
    expect(screen.queryByRole('link', { name: /revisar agora/i })).not.toBeInTheDocument();
  });

  it('aparece com revisão vencida, e a lista continua lá', async () => {
    apiMock.getReviewsToday.mockResolvedValue(VENCIDO);
    renderEm('/hoje');

    expect(await screen.findByRole('link', { name: /revisar agora/i })).toHaveAttribute(
      'href',
      '/revisar',
    );
    // `^M0.2`: o item da lista, e não o atalho "Continuar", que aponta para o mesmo nó (#104).
    expect(screen.getByRole('link', { name: /^M0\.2/ })).toHaveAttribute('href', '/no/M0.2');
  });

  it('some em modo demonstração', async () => {
    sessionStorage.setItem('fos.demo', 'on');
    apiMock.getReviewsToday.mockResolvedValue(VENCIDO);
    renderEm('/hoje');

    await screen.findByRole('link', { name: /^M0\.2/ });
    expect(screen.queryByRole('link', { name: /revisar agora/i })).not.toBeInTheDocument();
  });
});

/**
 * "Continuar de onde parei" (#104). A regra é `nextNodeToResume`, testada em `shared/domain`; aqui
 * vale o que só a tela garante: que o atalho mora na agenda, leva ao nó certo e que "tudo em dia"
 * não vira link quebrado.
 */
describe('atalho "Continuar" na agenda', () => {
  const ARVORE: TreeView = {
    modules: [
      {
        code: 'M0',
        title: 'Fundamentos',
        nodes: [
          { code: 'M0.1', title: 'Etiqueta de tatame', status: 'COMPLETED', prereqCodes: [] },
          { code: 'M0.2', title: 'Quedas seguras', status: 'AVAILABLE', prereqCodes: ['M0.1'] },
          { code: 'M0.3', title: 'Como tocar (tap)', status: 'LOCKED', prereqCodes: ['M0.2'] },
        ],
      },
    ],
  };

  beforeEach(() => {
    apiMock.getDisclaimer.mockResolvedValue({
      accepted: true,
      currentVersion: '2026-08',
      acceptedVersion: '2026-08',
    });
    // Nunca resolve: o teste só precisa saber para qual nó a tela foi, não desenhá-lo.
    apiMock.getNode.mockReturnValue(new Promise(() => {}));
  });

  it('com revisão vencida, aponta para a primeira da agenda, e não para um nó novo', async () => {
    apiMock.getTree.mockResolvedValue(ARVORE);
    apiMock.getReviewsToday.mockResolvedValue({
      today: '2026-08-18',
      dueCount: 2,
      due: [
        { nodeCode: 'M0.1', title: 'Etiqueta de tatame', daysOverdue: 4 },
        { nodeCode: 'M0.9', title: 'Outro', daysOverdue: 1 },
      ],
    });
    renderEm('/hoje');

    const atalho = await screen.findByRole('link', { name: /continuar: etiqueta de tatame/i });
    expect(atalho).toHaveAttribute('href', '/no/M0.1');
  });

  it('sem nada vencido, o clique leva ao próximo nó liberado da árvore', async () => {
    apiMock.getTree.mockResolvedValue(ARVORE);
    renderEm('/hoje');

    await userEvent.click(await screen.findByRole('link', { name: /continuar: quedas seguras/i }));

    await waitFor(() => expect(apiMock.getNode).toHaveBeenCalledWith('M0.2'));
  });

  it('com checklist do próximo grau, o atalho prefere o nó dela (#196)', async () => {
    apiMock.getTree.mockResolvedValue({
      modules: [
        {
          code: 'M0',
          nodes: [
            ...(ARVORE.modules?.[0]?.nodes ?? []),
            { code: 'M0.5', title: 'Pegadas de gi', status: 'AVAILABLE', prereqCodes: [] },
          ],
        },
      ],
    });
    apiMock.getRequirements.mockResolvedValue({ groups: [], nodeCodes: ['M0.5'] });
    renderEm('/hoje');

    expect(
      await screen.findByRole('link', { name: /continuar: pegadas de gi/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/da checklist do próximo grau/i)).toBeInTheDocument();
  });

  it('na agenda, o nó da checklist ganha a marca, e a ordem da fila não muda (#196)', async () => {
    apiMock.getTree.mockResolvedValue(ARVORE);
    apiMock.getReviewsToday.mockResolvedValue({
      today: '2026-08-18',
      dueCount: 2,
      due: [
        { nodeCode: 'M0.1', title: 'Etiqueta de tatame', daysOverdue: 3 },
        { nodeCode: 'M0.2', title: 'Quedas seguras', daysOverdue: 1 },
      ],
    });
    apiMock.getRequirements.mockResolvedValue({ groups: [], nodeCodes: ['M0.2'] });
    renderEm('/hoje');

    const marca = await screen.findByText('próximo grau');
    expect(marca.closest('a')).toHaveAttribute('href', '/no/M0.2');
    const itens = screen.getAllByRole('link').filter((a) => a.classList.contains('due-list__item'));
    expect(itens.map((a) => a.getAttribute('href'))).toEqual(['/no/M0.1', '/no/M0.2']);
  });

  it('tudo em dia: diz isso, sem atalho nenhum', async () => {
    apiMock.getTree.mockResolvedValue({
      modules: [
        {
          code: 'M0',
          nodes: [{ code: 'M0.1', title: 'Etiqueta', status: 'COMPLETED', prereqCodes: [] }],
        },
      ],
    });
    renderEm('/hoje');

    expect(await screen.findByText(/tudo em dia/i)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /continuar/i })).not.toBeInTheDocument();
  });

  it('com a árvore fora do ar, volta ao texto de antes, sem prometer nada', async () => {
    apiMock.getTree.mockRejectedValue(new Error('fora'));
    renderEm('/hoje');

    expect(await screen.findByText(/nada vencido hoje/i)).toBeInTheDocument();
    expect(screen.queryByText(/tudo em dia/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /continuar/i })).not.toBeInTheDocument();
  });
});

describe('menu principal (#225)', () => {
  beforeEach(() => {
    apiMock.getDisclaimer.mockResolvedValue({
      accepted: true,
      currentVersion: '2026-08',
      acceptedVersion: '2026-08',
    });
  });

  it('leva à graduação mesmo sem meta nem checklist, e marca a página atual', async () => {
    renderEm('/hoje');

    const menu = within(await screen.findByRole('navigation'));
    const item = menu.getByRole('link', { name: 'Graduação' });
    expect(item).not.toHaveAttribute('aria-current');

    await userEvent.click(item);

    expect(
      await screen.findByRole('heading', { name: /requisitos de graduação/i }),
    ).toBeInTheDocument();
    expect(menu.getByRole('link', { name: 'Graduação' })).toHaveAttribute('aria-current', 'page');
    expect(menu.getByRole('link', { name: 'Hoje' })).not.toHaveAttribute('aria-current');
  });
});
