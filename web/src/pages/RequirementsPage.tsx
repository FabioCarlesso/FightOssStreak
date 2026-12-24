import {
  countByLevel,
  levelFilterOf,
  parseRequirements,
  REQUIREMENT_LEVELS,
  suggestTechniques,
  type RequirementLevelFilter,
} from '@fos/domain';
import type {
  NodeSummary,
  Requirement,
  RequirementChecklist,
  RequirementGroup,
  RequirementLevel,
  RequirementPatch,
  TreeView,
} from '@fos/types';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.ts';
import { GraduationCard } from '../components/GraduationCard.tsx';
import { TechniquePicker } from '../components/TechniquePicker.tsx';
import { useAsync } from '../state/useAsync.ts';

const STATUS_LABEL: Record<NonNullable<Requirement['status']>, string> = {
  PENDENTE: 'Pendente',
  EM_ANDAMENTO: 'Em andamento',
  CONCLUIDO: 'Concluído',
};

const LEVEL_LABEL: Record<RequirementLevelFilter, string> = {
  NUNCA_VI: 'Nunca vi',
  MAIS_OU_MENOS: 'Mais ou menos',
  ENTENDO: 'Entendo',
  APLICO: 'Aplico',
  SEM_AVALIACAO: 'Sem avaliação',
};

const FILTERS: readonly RequirementLevelFilter[] = [...REQUIREMENT_LEVELS, 'SEM_AVALIACAO'];

const nomeDo = (group: RequirementGroup) => group.label ?? 'Grupo sem nome';

/**
 * Requisitos de graduação como checklist pessoal, em grupos por grau (#196, D78; #223, D80).
 *
 * A pessoa cola a lista que a academia dela entregou; o app a liga aos nós da árvore. Cada
 * requisito mostra **duas informações que não se misturam**: o status, derivado do progresso —
 * concluir o nó no quiz ou pelo drill conclui o requisito sem nada a fazer aqui —, e a
 * autoavaliação, que é o que a própria pessoa diz que sabe. O app nunca traz lista de academia: o
 * texto é dado da conta, e só ela o vê.
 */
export function RequirementsPage() {
  const remoto = useAsync(() => api.getRequirements(), []);
  const tree = useAsync(() => api.getTree(), []);
  const graduacao = useAsync(() => api.getGraduation(), []);
  // Toda escrita devolve a checklist inteira já recalculada: ela substitui a do servidor na tela.
  const [local, setLocal] = useState<RequirementChecklist | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Níveis tocados e ainda não confirmados, por requisito: o toque aparece na hora.
  const [pendentes, setPendentes] = useState<ReadonlyMap<number, RequirementLevel | null>>(
    new Map(),
  );
  const [filtro, setFiltro] = useState<RequirementLevelFilter | null>(null);
  // Avaliados com o filtro ligado continuam na tela até o filtro mudar: sumir no toque tiraria o
  // foco do teclado e a chance de desfazer.
  const [mantidos, setMantidos] = useState<ReadonlySet<number>>(new Set());
  const fila = useRef<Promise<unknown>>(Promise.resolve());

  const checklist = local ?? remoto.data;

  /**
   * Uma escrita de cada vez. Cada resposta traz a checklist inteira, então duas em paralelo que
   * voltassem fora de ordem deixariam a tela com a mais velha.
   */
  function enfileirar(acao: () => Promise<RequirementChecklist | void>): Promise<boolean> {
    const resultado = fila.current.then(async () => {
      setFailure(null);
      try {
        const nova = await acao();
        if (nova) setLocal(nova);
        else {
          setLocal(null);
          remoto.reload();
        }
        return true;
      } catch (cause) {
        setFailure(cause instanceof Error ? cause.message : String(cause));
        return false;
      }
    });
    fila.current = resultado;
    return resultado;
  }

  /** Devolve se deu certo: o formulário de colar só se limpa quando o texto entrou. */
  async function executar(acao: () => Promise<RequirementChecklist | void>): Promise<boolean> {
    setBusy(true);
    const ok = await enfileirar(acao);
    setBusy(false);
    return ok;
  }

  /**
   * Avaliar não trava a tela: a lista é longa, e esperar o servidor a cada toque (ou desabilitar o
   * botão que está com o foco) faria a pessoa desistir no quinto item.
   */
  function avaliar(id: number, level: RequirementLevel | null) {
    setPendentes((atual) => new Map(atual).set(id, level));
    if (filtro) setMantidos((atual) => new Set(atual).add(id));
    void enfileirar(() => api.setRequirementLevel(id, level)).then(() =>
      // Só sai se ninguém tocou de novo no mesmo requisito enquanto esta resposta vinha.
      setPendentes((atual) => {
        if (atual.get(id) !== level) return atual;
        const resto = new Map(atual);
        resto.delete(id);
        return resto;
      }),
    );
  }

  function filtrar(novo: RequirementLevelFilter | null) {
    setFiltro(novo);
    setMantidos(new Set());
  }

  if (remoto.error && !checklist) return <p className="error">{remoto.error.message}</p>;
  if (!checklist) return <p className="empty">Carregando requisitos…</p>;

  const grupos = (checklist.groups ?? []).map((group) => ({
    ...group,
    items: (group.items ?? []).map((item) => {
      const id = item.id ?? 0;
      return pendentes.has(id) ? { ...item, level: pendentes.get(id) ?? undefined } : item;
    }),
  }));
  const todos = grupos.flatMap((group) => group.items);

  return (
    <div className="stack">
      <section className="card">
        <header className="card__header">
          <h2>Requisitos de graduação</h2>
          <Link to="/hoje">Voltar</Link>
        </header>
        {todos.length === 0 && (
          <p className="hint">
            Cole a lista de requisitos que a sua academia entregou, um por linha. Ela fica só na sua
            conta.
          </p>
        )}
        <p className="hint">
          São duas informações: o <strong>status</strong> sai do seu progresso na árvore, e a{' '}
          <strong>autoavaliação</strong> é o que você diz que sabe. Uma não muda a outra. Bater a
          lista não é graduar: quem decide o grau é o professor.
        </p>
        {todos.length > 0 && <LevelFilter items={todos} value={filtro} onChange={filtrar} />}
      </section>

      <GraduationCard graduation={graduacao.data} showRequirementsLink={false} />

      {failure && (
        <p className="error" role="alert">
          {failure}
        </p>
      )}

      {grupos.map((group) => (
        <GroupCard
          key={group.id}
          group={group}
          others={grupos.filter((outro) => outro.id !== group.id)}
          tree={tree.data}
          busy={busy}
          filtering={filtro !== null}
          visible={(item) =>
            filtro === null || levelFilterOf(item) === filtro || mantidos.has(item.id ?? 0)
          }
          onLevel={avaliar}
          executar={executar}
        />
      ))}

      {grupos.length > 1 && (
        <section className="card">
          <ConfirmDelete
            label="Apagar a checklist inteira"
            question="Apagar todos os grupos e requisitos? Técnicas e progresso não são tocados."
            busy={busy}
            onConfirm={() => executar(() => api.deleteRequirements())}
          />
        </section>
      )}

      <ImportForm
        busy={busy}
        groups={grupos}
        onImport={(destino, text) => executar(() => api.importRequirements({ ...destino, text }))}
      />
    </div>
  );
}

/** Filtro por nível, com a contagem da lista inteira. O número vai no texto, e não só na cor. */
function LevelFilter({
  items,
  value,
  onChange,
}: {
  items: readonly Requirement[];
  value: RequirementLevelFilter | null;
  onChange: (value: RequirementLevelFilter | null) => void;
}) {
  const contagem = countByLevel(items);
  const opcoes = [
    { id: null, texto: `Todos (${items.length})` },
    ...FILTERS.map((id) => ({ id, texto: `${LEVEL_LABEL[id]} (${contagem[id]})` })),
  ];
  return (
    <div className="session-form__chips" role="group" aria-label="Filtrar por autoavaliação">
      {opcoes.map((op) => (
        <button
          key={op.id ?? 'TODOS'}
          type="button"
          className={value === op.id ? 'chip chip--on' : 'chip'}
          aria-pressed={value === op.id}
          onClick={() => onChange(op.id)}
        >
          {op.texto}
        </button>
      ))}
    </div>
  );
}

function GroupCard({
  group,
  others,
  tree,
  busy,
  filtering,
  visible,
  onLevel,
  executar,
}: {
  group: RequirementGroup;
  others: readonly RequirementGroup[];
  tree: TreeView | null;
  busy: boolean;
  filtering: boolean;
  visible: (item: Requirement) => boolean;
  onLevel: (id: number, level: RequirementLevel | null) => void;
  executar: (acao: () => Promise<RequirementChecklist | void>) => Promise<boolean>;
}) {
  const [renomeando, setRenomeando] = useState<string | null>(null);
  const id = group.id ?? 0;
  const itens = group.items ?? [];
  const visiveis = itens.filter(visible);
  const contagem = countByLevel(itens);
  const titulo = `grupo-${id}`;

  return (
    <section className="card" aria-labelledby={titulo}>
      <header className="card__header">
        <h2 id={titulo}>{nomeDo(group)}</h2>
        {group.onHome && others.length > 0 && <span className="pill">Usado na home</span>}
      </header>
      {itens.length > 0 ? (
        <>
          <p className="requirements__summary">
            <strong>{group.done ?? 0}</strong> de {itens.length} requisitos concluídos
          </p>
          <p className="hint">
            Autoavaliação: {FILTERS.map((f) => `${LEVEL_LABEL[f]} ${contagem[f]}`).join(' · ')}
          </p>
        </>
      ) : (
        <p className="hint">Nenhum requisito neste grupo.</p>
      )}

      {visiveis.length > 0 && (
        <ol className="requirements">
          {visiveis.map((item) => {
            const indice = itens.indexOf(item);
            return (
              <RequirementItem
                key={item.id}
                item={item}
                position={indice + 1}
                others={others}
                tree={tree}
                // Com o filtro ligado, "subir" pularia itens que a pessoa não está vendo.
                sortable={!filtering}
                first={indice === 0}
                last={indice === itens.length - 1}
                busy={busy}
                onLevel={(level) => onLevel(item.id ?? 0, level)}
                onPatch={(patch) => executar(() => api.updateRequirement(item.id ?? 0, patch))}
                onMove={(delta) => {
                  const ids = itens.map((i) => i.id ?? 0);
                  const [movido] = ids.splice(indice, 1);
                  ids.splice(indice + delta, 0, movido!);
                  void executar(() => api.reorderRequirements(id, ids));
                }}
                onDelete={() => executar(() => api.deleteRequirement(item.id ?? 0))}
              />
            );
          })}
        </ol>
      )}
      {itens.length > 0 && visiveis.length === 0 && (
        <p className="empty">Nenhum requisito deste grupo neste filtro.</p>
      )}

      {renomeando !== null ? (
        <form
          className="requirement__actions"
          onSubmit={(event) => {
            event.preventDefault();
            void executar(() => api.renameRequirementGroup(id, renomeando)).then((ok) => {
              if (ok) setRenomeando(null);
            });
          }}
        >
          <input
            aria-label="Novo nome do grupo"
            value={renomeando}
            maxLength={60}
            onChange={(event) => setRenomeando(event.target.value)}
          />
          <button type="submit" disabled={busy || renomeando.trim() === ''}>
            Salvar nome
          </button>
          <button type="button" className="link-button" onClick={() => setRenomeando(null)}>
            Cancelar
          </button>
        </form>
      ) : (
        <div className="requirement__actions requirements__group-actions">
          {!group.onHome && (
            <button
              type="button"
              className="link-button"
              disabled={busy}
              onClick={() => void executar(() => api.useRequirementGroupOnHome(id))}
              aria-label={`Usar na home: ${nomeDo(group)}`}
            >
              Usar na home
            </button>
          )}
          <button
            type="button"
            className="link-button"
            disabled={busy}
            onClick={() => setRenomeando(group.label ?? '')}
            aria-label={`Renomear grupo: ${nomeDo(group)}`}
          >
            Renomear grupo
          </button>
          <ConfirmDelete
            label="Apagar grupo"
            name={nomeDo(group)}
            question="Apagar o grupo e os requisitos dele? Técnicas e progresso não são tocados."
            busy={busy}
            onConfirm={() => executar(() => api.deleteRequirementGroup(id))}
          />
        </div>
      )}
    </section>
  );
}

function ImportForm({
  busy,
  groups,
  onImport,
}: {
  busy: boolean;
  groups: readonly RequirementGroup[];
  onImport: (destino: { groupId?: number; label?: string }, text: string) => Promise<boolean>;
}) {
  // Vazio é "grupo novo", e é o padrão: colar o 2º grau dentro do 1º por engano dá mais trabalho
  // para desfazer do que dar nome a um grupo.
  const [escolhido, setEscolhido] = useState('');
  const [label, setLabel] = useState('');
  const [text, setText] = useState('');
  // O grupo escolhido pode ter sido apagado depois: aí volta a ser grupo novo.
  const destino = groups.find((group) => String(group.id) === escolhido);

  // Prévia com a mesma regra do servidor: a pessoa vê quantos requisitos o texto vira antes de
  // mandar, e a linha longa demais aparece aqui, e não só no erro da resposta.
  let previa: string[] = [];
  let problema: string | null = null;
  try {
    previa = parseRequirements(text);
  } catch (erro) {
    problema = erro instanceof Error ? erro.message : String(erro);
  }

  return (
    <form
      className="card session-form"
      onSubmit={(event) => {
        event.preventDefault();
        void onImport(destino ? { groupId: destino.id } : { label }, text).then((ok) => {
          if (!ok) return;
          setText('');
          setLabel('');
        });
      }}
    >
      <h2>Colar requisitos</h2>
      {groups.length > 0 && (
        <label className="session-form__field">
          <span>Grupo</span>
          <select
            value={destino ? escolhido : ''}
            onChange={(event) => setEscolhido(event.target.value)}
          >
            <option value="">Grupo novo</option>
            {groups.map((group) => (
              <option key={group.id} value={group.id}>
                {nomeDo(group)}
              </option>
            ))}
          </select>
        </label>
      )}
      {!destino && (
        <label className="session-form__field">
          <span>Nome do grupo novo</span>
          <input
            value={label}
            maxLength={60}
            required
            onChange={(event) => setLabel(event.target.value)}
            placeholder="Ex.: branca 2º grau"
          />
        </label>
      )}
      <label className="session-form__field">
        <span>Um requisito por linha</span>
        <textarea
          rows={6}
          value={text}
          maxLength={8000}
          onChange={(event) => setText(event.target.value)}
          placeholder="Marcadores (•, -, 1.) e linhas vazias são limpos."
        />
      </label>
      {problema ? (
        <p className="error">{problema}</p>
      ) : (
        previa.length > 0 && (
          <p className="hint">
            {previa.length === 1 ? 'Vira 1 requisito' : `Vira ${previa.length} requisitos`}
            {destino ? `, ao fim de ${nomeDo(destino)}.` : ', em um grupo novo.'}
          </p>
        )
      )}
      <button type="submit" disabled={busy || previa.length === 0 || problema !== null}>
        Adicionar à checklist
      </button>
    </form>
  );
}

function RequirementItem({
  item,
  position,
  others,
  tree,
  sortable,
  first,
  last,
  busy,
  onLevel,
  onPatch,
  onMove,
  onDelete,
}: {
  item: Requirement;
  position: number;
  others: readonly RequirementGroup[];
  tree: TreeView | null;
  sortable: boolean;
  first: boolean;
  last: boolean;
  busy: boolean;
  onLevel: (level: RequirementLevel | null) => void;
  onPatch: (patch: RequirementPatch) => Promise<boolean>;
  onMove: (delta: number) => void;
  onDelete: () => Promise<boolean>;
}) {
  const [editando, setEditando] = useState<'tecnicas' | 'grupo' | null>(null);
  const nodes = item.nodes ?? [];
  const status = item.status ?? 'PENDENTE';

  return (
    // `value` mantém o número do item no grupo quando o filtro esconde os anteriores.
    <li className="requirement" value={position}>
      <div className="requirement__head">
        <span className="requirement__text">{item.text}</span>
        <span className={`pill requirement__status requirement__status--${status.toLowerCase()}`}>
          {nodes.length > 0 && 'Na árvore: '}
          {STATUS_LABEL[status]}
        </span>
      </div>

      {nodes.length > 0 ? (
        <ul className="requirement__nodes">
          {nodes.map((node) => (
            <li key={node.code}>
              <Link to={`/no/${node.code}`}>{node.code}</Link> {node.title}
            </li>
          ))}
        </ul>
      ) : (
        <label className="requirement__manual">
          <input
            type="checkbox"
            checked={item.manualDone ?? false}
            disabled={busy}
            onChange={(event) => void onPatch({ manualDone: event.target.checked })}
          />
          Feito (requisito sem técnica no currículo)
        </label>
      )}

      <div className="session-form__chips" role="group" aria-label={`Autoavaliação: ${item.text}`}>
        {REQUIREMENT_LEVELS.map((level) => {
          const marcado = item.level === level;
          return (
            <button
              key={level}
              type="button"
              className={marcado ? 'chip chip--on' : 'chip'}
              aria-pressed={marcado}
              title={marcado ? 'Toque de novo para desfazer' : undefined}
              onClick={() => onLevel(marcado ? null : level)}
            >
              {marcado && <span aria-hidden="true">✓ </span>}
              {LEVEL_LABEL[level]}
            </button>
          );
        })}
      </div>

      {editando === 'tecnicas' && (
        <LinkEditor
          item={item}
          tree={tree}
          busy={busy}
          onCancel={() => setEditando(null)}
          onConfirm={(codes) =>
            onPatch({ nodeCodes: codes }).then((ok) => {
              if (ok) setEditando(null);
            })
          }
        />
      )}
      {editando === 'grupo' && (
        <GroupPicker
          groups={others}
          text={item.text ?? ''}
          busy={busy}
          onCancel={() => setEditando(null)}
          onConfirm={(groupId) => void onPatch({ groupId })}
        />
      )}
      {editando === null && (
        <div className="requirement__actions">
          <button
            type="button"
            className="link-button"
            disabled={busy}
            onClick={() => setEditando('tecnicas')}
          >
            {nodes.length > 0 ? 'Editar técnicas' : 'Ligar técnicas'}
          </button>
          {sortable && (
            <>
              <button
                type="button"
                className="link-button"
                disabled={busy || first}
                onClick={() => onMove(-1)}
                aria-label={`Subir: ${item.text}`}
              >
                Subir
              </button>
              <button
                type="button"
                className="link-button"
                disabled={busy || last}
                onClick={() => onMove(1)}
                aria-label={`Descer: ${item.text}`}
              >
                Descer
              </button>
            </>
          )}
          {others.length > 0 && (
            <button
              type="button"
              className="link-button"
              disabled={busy}
              onClick={() => setEditando('grupo')}
              aria-label={`Mudar de grupo: ${item.text}`}
            >
              Mudar de grupo
            </button>
          )}
          <button
            type="button"
            className="link-button"
            disabled={busy}
            onClick={() => void onDelete()}
            aria-label={`Remover: ${item.text}`}
          >
            Remover
          </button>
        </div>
      )}
    </li>
  );
}

/** Escolher e confirmar em dois gestos: mover no `onChange` dispararia a cada seta do teclado. */
function GroupPicker({
  groups,
  text,
  busy,
  onCancel,
  onConfirm,
}: {
  groups: readonly RequirementGroup[];
  text: string;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (groupId: number) => void;
}) {
  const [destino, setDestino] = useState(groups[0]?.id ?? 0);
  return (
    <div className="requirement__actions">
      <select
        aria-label={`Novo grupo de: ${text}`}
        value={destino}
        onChange={(event) => setDestino(Number(event.target.value))}
      >
        {groups.map((group) => (
          <option key={group.id} value={group.id}>
            {nomeDo(group)}
          </option>
        ))}
      </select>
      <button type="button" disabled={busy} onClick={() => onConfirm(destino)}>
        Mover
      </button>
      <button type="button" className="link-button" disabled={busy} onClick={onCancel}>
        Cancelar
      </button>
    </div>
  );
}

/**
 * Ligar o requisito a técnicas. As sugestões saem da busca de `@fos/domain` e vêm **desmarcadas**:
 * a ligação só é gravada quando a pessoa confirma, e sugerir não é decidir.
 */
function LinkEditor({
  item,
  tree,
  busy,
  onCancel,
  onConfirm,
}: {
  item: Requirement;
  tree: TreeView | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (codes: string[]) => Promise<void>;
}) {
  const atuais = (item.nodes ?? []).map((node) => node.code ?? '');
  const [marcados, setMarcados] = useState<string[]>(atuais);
  const [extras, setExtras] = useState<Array<{ code: string; title: string }>>([]);

  const nos: NodeSummary[] = (tree?.modules ?? []).flatMap((module) => module.nodes ?? []);
  const sugestoes = suggestTechniques(nos, item.text ?? '', tree?.positions ?? []);
  const opcoes = [
    ...(item.nodes ?? []).map((n) => ({ code: n.code ?? '', title: n.title ?? '' })),
    ...sugestoes.map((n) => ({ code: n.code ?? '', title: n.title ?? '' })),
    ...extras,
  ].filter((op, i, lista) => lista.findIndex((o) => o.code === op.code) === i);

  function alternar(code: string) {
    setMarcados((atual) =>
      atual.includes(code) ? atual.filter((c) => c !== code) : [...atual, code],
    );
  }

  return (
    <div className="requirement__link">
      {opcoes.length === 0 ? (
        <p className="hint">Nenhuma técnica parecida no currículo. Busque abaixo, se houver.</p>
      ) : (
        <ul className="requirement__options">
          {opcoes.map((op) => (
            <li key={op.code}>
              <label>
                <input
                  type="checkbox"
                  checked={marcados.includes(op.code)}
                  onChange={() => alternar(op.code)}
                />
                <span className="due-list__code">{op.code}</span> {op.title}
                {!atuais.includes(op.code) && sugestoes.some((s) => s.code === op.code) && (
                  <span className="pill"> sugerida</span>
                )}
              </label>
            </li>
          ))}
        </ul>
      )}
      <TechniquePicker
        tree={tree}
        exclude={opcoes.map((op) => op.code)}
        onPick={(node) => {
          const code = node.code ?? '';
          setExtras((atual) => [...atual, { code, title: node.title ?? '' }]);
          setMarcados((atual) => (atual.includes(code) ? atual : [...atual, code]));
        }}
      />
      <div className="requirement__actions">
        <button type="button" disabled={busy} onClick={() => void onConfirm(marcados)}>
          Confirmar ligação
        </button>
        <button type="button" className="link-button" disabled={busy} onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </div>
  );
}

/** Apagar em bloco pede um segundo toque — sem diálogo do navegador, que trava a tela. */
function ConfirmDelete({
  label,
  name,
  question,
  busy,
  onConfirm,
}: {
  label: string;
  /** O que está sendo apagado, para o leitor de tela separar um grupo do outro. */
  name?: string;
  question: string;
  busy: boolean;
  onConfirm: () => Promise<boolean>;
}) {
  const [confirmando, setConfirmando] = useState(false);
  if (!confirmando) {
    return (
      <button
        type="button"
        className="link-button"
        disabled={busy}
        onClick={() => setConfirmando(true)}
        aria-label={name ? `${label}: ${name}` : undefined}
      >
        {label}
      </button>
    );
  }
  return (
    <p className="requirements__danger">
      {question}{' '}
      <button type="button" disabled={busy} onClick={() => void onConfirm()}>
        Apagar
      </button>{' '}
      <button type="button" className="link-button" onClick={() => setConfirmando(false)}>
        Cancelar
      </button>
    </p>
  );
}
