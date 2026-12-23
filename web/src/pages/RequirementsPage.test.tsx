import type { GraduationView, RequirementChecklist, TreeView } from '@fos/types';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RequirementsPage } from './RequirementsPage.tsx';

/**
 * Checklist de graduação (#196, D78; #223, D80): colar, ligar e marcar. O que importa aqui é que a
 * sugestão de técnica nunca vire vínculo sozinha — ela vem desmarcada e só é gravada na
 * confirmação — e que o requisito sem técnica se marque à mão. A lista é fictícia.
 */
const { apiMock } = vi.hoisted(() => ({
  apiMock: {
    getRequirements: vi.fn<() => Promise<RequirementChecklist>>(),
    getTree: vi.fn<() => Promise<TreeView>>(),
    getGraduation: vi.fn<() => Promise<GraduationView>>(),
    importRequirements:
      vi.fn<
        (b: { groupId?: number; label?: string; text: string }) => Promise<RequirementChecklist>
      >(),
    updateRequirement: vi.fn<(id: number, p: object) => Promise<RequirementChecklist>>(),
    reorderRequirements: vi.fn<(group: number, ids: number[]) => Promise<RequirementChecklist>>(),
    deleteRequirement: vi.fn<(id: number) => Promise<RequirementChecklist>>(),
    setRequirementLevel:
      vi.fn<(id: number, level: string | null) => Promise<RequirementChecklist>>(),
    renameRequirementGroup: vi.fn<(id: number, l: string) => Promise<RequirementChecklist>>(),
    useRequirementGroupOnHome: vi.fn<(id: number) => Promise<RequirementChecklist>>(),
    deleteRequirementGroup: vi.fn<(id: number) => Promise<RequirementChecklist>>(),
    deleteRequirements: vi.fn<() => Promise<void>>(),
  },
}));

vi.mock('../api/client.ts', async () => {
  const real = await vi.importActual<typeof import('@fos/api-client')>('@fos/api-client');
  return { api: apiMock, ApiError: real.ApiError };
});

const ARVORE: TreeView = {
  modules: [
    {
      code: 'M1',
      nodes: [
        { code: 'M1.4', title: 'Fuga de montada: upa e elbow escape', positionCodes: ['MONTADA'] },
        { code: 'M7.1', title: 'Kimura', positionCodes: [], aliases: ['chave de ombro'] },
      ],
    },
  ],
  positions: [{ code: 'MONTADA', name: 'Montada', aliases: [], family: 'CONTROLE_POR_CIMA' }],
};

const item = (id: number, text: string, extra: object = {}) => ({
  id,
  order: id,
  text,
  status: 'PENDENTE' as const,
  manualDone: false,
  nodes: [],
  ...extra,
});

const COM_ITENS: RequirementChecklist = {
  label: 'branca 2º grau',
  done: 0,
  total: 2,
  nodeCodes: [],
  groups: [
    {
      id: 10,
      label: 'branca 2º grau',
      onHome: true,
      done: 0,
      total: 2,
      items: [item(1, 'Fuga da montada'), item(2, 'Tempo de faixa')],
    },
  ],
};

const DOIS_GRUPOS: RequirementChecklist = {
  ...COM_ITENS,
  groups: [
    {
      id: 10,
      label: 'branca 1º grau',
      onHome: true,
      done: 1,
      total: 3,
      items: [
        item(1, 'Fuga da montada', {
          status: 'CONCLUIDO',
          level: 'NUNCA_VI',
          nodes: [{ code: 'M1.4', title: 'Fuga de montada' }],
        }),
        item(2, 'Tempo de faixa'),
        item(3, 'Kimura', { level: 'APLICO' }),
      ],
    },
    {
      id: 20,
      label: 'branca 2º grau',
      onHome: false,
      done: 0,
      total: 1,
      items: [item(4, 'Raspagem de tesoura')],
    },
  ],
};

/** O servidor de mentira: devolve a checklist com o nível gravado. */
function comNivel(base: RequirementChecklist, id: number, level: string | null) {
  return {
    ...base,
    groups: base.groups!.map((g) => ({
      ...g,
      items: g.items!.map((i) => (i.id === id ? { ...i, level: level ?? undefined } : i)),
    })),
  } as RequirementChecklist;
}

const grupo = (name: string) => screen.getByRole('region', { name });
const nivel = (texto: string, nome: string) =>
  within(screen.getByRole('group', { name: `Autoavaliação: ${texto}` })).getByRole('button', {
    name: nome,
  });

beforeEach(() => {
  vi.clearAllMocks();
  apiMock.getTree.mockResolvedValue(ARVORE);
  apiMock.getGraduation.mockResolvedValue({});
});

function renderPage() {
  return render(
    <MemoryRouter>
      <RequirementsPage />
    </MemoryRouter>,
  );
}

describe('RequirementsPage', () => {
  it('cola a lista: mostra a prévia limpa e manda o texto como foi colado', async () => {
    apiMock.getRequirements.mockResolvedValue({ groups: [], nodeCodes: [] });
    apiMock.importRequirements.mockResolvedValue(COM_ITENS);
    renderPage();

    await userEvent.type(await screen.findByLabelText(/nome do grupo novo/i), 'branca 2º grau');
    const campo = screen.getByLabelText(/um requisito por linha/i);
    await userEvent.type(campo, '• Fuga da montada{enter}{enter}- Tempo de faixa');
    expect(screen.getByText(/vira 2 requisitos/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /adicionar à checklist/i }));
    expect(apiMock.importRequirements).toHaveBeenCalledWith({
      label: 'branca 2º grau',
      text: '• Fuga da montada\n\n- Tempo de faixa',
    });
    expect(await screen.findByText(/de 2 requisitos concluídos/i)).toBeInTheDocument();
  });

  it('a sugestão vem desmarcada, e só a confirmação grava o vínculo', async () => {
    apiMock.getRequirements.mockResolvedValue(COM_ITENS);
    apiMock.updateRequirement.mockResolvedValue(COM_ITENS);
    renderPage();

    const linha = (await screen.findByText('Fuga da montada')).closest('li')!;
    await userEvent.click(within(linha).getByRole('button', { name: /ligar técnicas/i }));

    // "montada" sugere M1.4, mas sugerir não é decidir: nada vem marcado.
    const sugestao = within(linha).getByRole('checkbox', { name: /M1\.4/ });
    expect(sugestao).not.toBeChecked();
    expect(within(linha).getByText(/sugerida/i)).toBeInTheDocument();
    expect(apiMock.updateRequirement).not.toHaveBeenCalled();

    await userEvent.click(sugestao);
    await userEvent.click(within(linha).getByRole('button', { name: /confirmar ligação/i }));
    expect(apiMock.updateRequirement).toHaveBeenCalledWith(1, { nodeCodes: ['M1.4'] });
  });

  it('requisito sem técnica se marca à mão', async () => {
    apiMock.getRequirements.mockResolvedValue(COM_ITENS);
    apiMock.updateRequirement.mockResolvedValue(COM_ITENS);
    renderPage();

    const linha = (await screen.findByText('Tempo de faixa')).closest('li')!;
    await userEvent.click(within(linha).getByRole('checkbox', { name: /feito/i }));
    expect(apiMock.updateRequirement).toHaveBeenCalledWith(2, { manualDone: true });
  });

  it('apagar o grupo e a checklist inteira pedem um segundo toque, sem diálogo do navegador', async () => {
    apiMock.getRequirements.mockResolvedValue(DOIS_GRUPOS);
    apiMock.deleteRequirementGroup.mockResolvedValue(DOIS_GRUPOS);
    apiMock.deleteRequirements.mockResolvedValue();
    renderPage();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Apagar grupo: branca 2º grau' }),
    );
    expect(apiMock.deleteRequirementGroup).not.toHaveBeenCalled();
    const segundo = grupo('branca 2º grau');
    await userEvent.click(within(segundo).getByRole('button', { name: 'Apagar' }));
    expect(apiMock.deleteRequirementGroup).toHaveBeenCalledWith(20);
    await userEvent.click(within(segundo).getByRole('button', { name: 'Cancelar' }));

    await userEvent.click(screen.getByRole('button', { name: /apagar a checklist inteira/i }));
    expect(apiMock.deleteRequirements).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Apagar' }));
    expect(apiMock.deleteRequirements).toHaveBeenCalledTimes(1);
  });
});

describe('autoavaliação e grupos (#223)', () => {
  it('um toque avalia na hora, e o segundo no mesmo nível desfaz', async () => {
    apiMock.getRequirements.mockResolvedValue(DOIS_GRUPOS);
    let responder: (c: RequirementChecklist) => void = () => {};
    apiMock.setRequirementLevel.mockImplementationOnce(
      () => new Promise((resolve) => (responder = resolve)),
    );
    renderPage();
    await screen.findByText('Tempo de faixa');

    await userEvent.click(nivel('Tempo de faixa', 'Entendo'));
    expect(apiMock.setRequirementLevel).toHaveBeenCalledWith(2, 'ENTENDO');
    // Antes da resposta, e sem perder o foco do teclado.
    expect(nivel('Tempo de faixa', 'Entendo')).toHaveAttribute('aria-pressed', 'true');
    expect(nivel('Tempo de faixa', 'Entendo')).toHaveFocus();
    await act(() => Promise.resolve(responder(comNivel(DOIS_GRUPOS, 2, 'ENTENDO'))));
    expect(nivel('Tempo de faixa', 'Entendo')).toHaveAttribute('aria-pressed', 'true');

    apiMock.setRequirementLevel.mockResolvedValue(comNivel(DOIS_GRUPOS, 2, null));
    await userEvent.keyboard('{Enter}');
    expect(apiMock.setRequirementLevel).toHaveBeenLastCalledWith(2, null);
    expect(nivel('Tempo de faixa', 'Entendo')).toHaveAttribute('aria-pressed', 'false');
  });

  it('toques seguidos vão um de cada vez, e nenhum se perde', async () => {
    apiMock.getRequirements.mockResolvedValue(DOIS_GRUPOS);
    let responder: (c: RequirementChecklist) => void = () => {};
    apiMock.setRequirementLevel.mockImplementationOnce(
      () => new Promise((resolve) => (responder = resolve)),
    );
    const primeira = comNivel(DOIS_GRUPOS, 2, 'ENTENDO');
    apiMock.setRequirementLevel.mockResolvedValue(comNivel(primeira, 4, 'NUNCA_VI'));
    renderPage();
    await screen.findByText('Tempo de faixa');

    await userEvent.click(nivel('Tempo de faixa', 'Entendo'));
    await userEvent.click(nivel('Raspagem de tesoura', 'Nunca vi'));
    expect(apiMock.setRequirementLevel).toHaveBeenCalledTimes(1);
    expect(nivel('Raspagem de tesoura', 'Nunca vi')).toHaveAttribute('aria-pressed', 'true');

    await act(() => Promise.resolve(responder(primeira)));
    expect(apiMock.setRequirementLevel).toHaveBeenCalledTimes(2);
    expect(nivel('Tempo de faixa', 'Entendo')).toHaveAttribute('aria-pressed', 'true');
    expect(nivel('Raspagem de tesoura', 'Nunca vi')).toHaveAttribute('aria-pressed', 'true');
  });

  it('se gravar falha, o nível volta ao que era e o erro é anunciado', async () => {
    apiMock.getRequirements.mockResolvedValue(DOIS_GRUPOS);
    apiMock.setRequirementLevel.mockRejectedValue(new Error('Sem conexão'));
    renderPage();
    await screen.findByText('Kimura');

    await userEvent.click(nivel('Kimura', 'Nunca vi'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Sem conexão');
    expect(nivel('Kimura', 'Aplico')).toHaveAttribute('aria-pressed', 'true');
    expect(nivel('Kimura', 'Nunca vi')).toHaveAttribute('aria-pressed', 'false');
  });

  it('status da árvore e autoavaliação aparecem como informações distintas', async () => {
    apiMock.getRequirements.mockResolvedValue(DOIS_GRUPOS);
    renderPage();

    const linha = (await screen.findByText('Fuga da montada')).closest('li')!;
    expect(within(linha).getByText(/na árvore: concluído/i)).toBeInTheDocument();
    expect(nivel('Fuga da montada', 'Nunca vi')).toHaveAttribute('aria-pressed', 'true');
    expect(
      within(grupo('branca 1º grau')).getByText(/nunca vi 1 .* sem avaliação 1/i),
    ).toBeVisible();
  });

  it('o filtro vale para todos os grupos, e quem é avaliado nele não some no toque', async () => {
    apiMock.getRequirements.mockResolvedValue(DOIS_GRUPOS);
    apiMock.setRequirementLevel.mockResolvedValue(comNivel(DOIS_GRUPOS, 4, 'APLICO'));
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Sem avaliação (2)' }));
    expect(screen.getByText('Tempo de faixa')).toBeInTheDocument();
    expect(screen.getByText('Raspagem de tesoura')).toBeInTheDocument();
    expect(screen.queryByText('Kimura')).not.toBeInTheDocument();
    // Reordenar com itens escondidos moveria por cima do que não se vê.
    expect(screen.queryByRole('button', { name: /^subir/i })).not.toBeInTheDocument();

    await userEvent.click(nivel('Raspagem de tesoura', 'Aplico'));
    expect(nivel('Raspagem de tesoura', 'Aplico')).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Sem avaliação (1)' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Nunca vi (1)' }));
    expect(screen.queryByText('Raspagem de tesoura')).not.toBeInTheDocument();
    expect(
      within(grupo('branca 2º grau')).getByText(/nenhum requisito deste grupo neste filtro/i),
    ).toBeInTheDocument();
  });

  it('cola em um grupo que já existe, move entre grupos e escolhe o da home', async () => {
    apiMock.getRequirements.mockResolvedValue(DOIS_GRUPOS);
    apiMock.importRequirements.mockResolvedValue(DOIS_GRUPOS);
    apiMock.updateRequirement.mockResolvedValue(DOIS_GRUPOS);
    apiMock.reorderRequirements.mockResolvedValue(DOIS_GRUPOS);
    apiMock.useRequirementGroupOnHome.mockResolvedValue(DOIS_GRUPOS);
    renderPage();

    await userEvent.selectOptions(await screen.findByLabelText('Grupo'), 'branca 2º grau');
    await userEvent.type(screen.getByLabelText(/um requisito por linha/i), 'Armlock');
    await userEvent.click(screen.getByRole('button', { name: /adicionar à checklist/i }));
    expect(apiMock.importRequirements).toHaveBeenCalledWith({ groupId: 20, text: 'Armlock' });

    await userEvent.click(screen.getByRole('button', { name: 'Mudar de grupo: Kimura' }));
    expect(apiMock.updateRequirement).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Mover' }));
    expect(apiMock.updateRequirement).toHaveBeenCalledWith(3, { groupId: 20 });

    // A ordem é do grupo: só os ids dele.
    await userEvent.click(screen.getByRole('button', { name: 'Subir: Tempo de faixa' }));
    expect(apiMock.reorderRequirements).toHaveBeenCalledWith(10, [2, 1, 3]);

    expect(within(grupo('branca 1º grau')).getByText('Usado na home')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Usar na home: branca 2º grau' }));
    expect(apiMock.useRequirementGroupOnHome).toHaveBeenCalledWith(20);
  });

  it('renomeia o grupo', async () => {
    apiMock.getRequirements.mockResolvedValue(DOIS_GRUPOS);
    apiMock.renameRequirementGroup.mockResolvedValue(DOIS_GRUPOS);
    renderPage();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Renomear grupo: branca 1º grau' }),
    );
    const campo = screen.getByLabelText('Novo nome do grupo');
    await userEvent.clear(campo);
    await userEvent.type(campo, 'azul{Enter}');
    expect(apiMock.renameRequirementGroup).toHaveBeenCalledWith(10, 'azul');
  });
});
