/**
 * Aliases estáveis sobre os tipos gerados do OpenAPI.
 *
 * O arquivo `generated/api.ts` é regenerado por `npm run gen:types` e não deve ser editado. Este
 * arquivo existe para que o resto do código importe `NodeDetail` em vez de
 * `components['schemas']['NodeDetailView']` — assim uma renomeação no backend quebra em um lugar só.
 */
import type { components } from '../generated/api.ts';

type Schemas = components['schemas'];

export type TreeView = Schemas['TreeView'];
export type ModuleView = Schemas['ModuleView'];
export type NodeSummary = Schemas['NodeSummaryView'];
export type NodeDetail = Schemas['NodeDetailView'];
export type ProgressSummary = Schemas['ProgressSummary'];
export type PrereqView = Schemas['PrereqView'];
export type VideoView = Schemas['VideoView'];
export type ExtraVideoView = Schemas['ExtraVideoView'];
export type SrsView = Schemas['SrsView'];
export type DrillEntry = Schemas['DrillEntryView'];
export type PinnedNoteRequest = Schemas['PinnedNoteRequest'];
export type PinnedNote = Schemas['PinnedNoteView'];

export type QuizQuestionView = Schemas['QuestionView'];
export type QuizOptionView = Schemas['OptionView'];
export type QuizSubmission = Schemas['QuizSubmission'];
export type QuizResult = Schemas['QuizResult'];
export type QuestionFeedback = Schemas['QuestionFeedback'];

export type StreakView = Schemas['StreakView'];
export type DrillRequest = Schemas['DrillRequest'];
export type DrillResult = Schemas['DrillResult'];
export type ReviewAgenda = Schemas['ReviewAgenda'];
export type DueItem = Schemas['DueItemView'];
export type DisclaimerStatus = Schemas['DisclaimerStatus'];

/**
 * Histórico de dias com registro — o heatmap da tela inicial (#102).
 *
 * `days` é esparso: só os dias que têm algo. Quem desenha o vazio é a grade de `@fos/domain`, a
 * partir de `from`/`to`.
 */
export type StreakHistory = Schemas['StreakHistory'];
export type StreakHistoryDay = Schemas['HistoryDay'];

/**
 * Diário de treino (#114, D56/D57/D58).
 *
 * A sessão é a unidade do que aconteceu no tatame, e técnica vinculada continua sendo um drill —
 * daí `TechniqueView` carregar `recall` e `note`, e não um tipo próprio de "técnica da sessão".
 */
export type TrainingSession = Schemas['SessionView'];
export type TrainingSessionRequest = Schemas['SessionRequest'];
export type TrainingSessionPatch = Schemas['SessionPatch'];
export type SessionTechnique = Schemas['TechniqueView'];
export type SessionTechniqueRequest = Schemas['TechniqueRequest'];
export type DiaryDay = Schemas['DiaryDay'];
export type DiaryTimeline = Schemas['DiaryTimeline'];
/** `AULA | DRILL | ROLA | FISICO | DESCANSO | OUTRO`. `DESCANSO` não conta como treino (D58). */
export type SessionKind = NonNullable<TrainingSession['kind']>;
/** `BEM | NEUTRO | MAL`. Guardado e mostrado, nunca interpretado (D57). */
export type Feeling = NonNullable<TrainingSession['feeling']>;
/** `GI | NOGI` — como a aula aconteceu, não conteúdo No-Gi (#193, D75). */
export type SessionAttire = NonNullable<TrainingSession['attire']>;

/**
 * Próximo grau (#193, D75): a meta que a pessoa digita a partir do que a academia dela exige, e as
 * aulas que o diário já registrou desde o último grau. Sem meta, `goal` e `classes` vêm nulos.
 */
export type GraduationView = Schemas['GraduationView'];
export type GraduationGoal = Schemas['GoalView'];
export type GraduationGoalRequest = Schemas['GoalRequest'];
export type GraduationClassCount = Schemas['ClassCount'];
export type DemoSession = Schemas['DemoSessionView'];

export type MvpMetrics = Schemas['MvpMetrics'];
export type CountedMetric = Schemas['Counted'];
export type SrsAdherence = Schemas['SrsAdherence'];

export type AccountView = Schemas['AccountView'];
/** `ADMIN` ou `USUARIO` (D48). É por ele que a web decide o que mostrar de administração. */
export type Role = NonNullable<AccountView['role']>;
export type AuthProviderView = Schemas['AuthProviderView'];
export type AuthProviders = Schemas['AuthProviders'];
/**
 * Se um link de e-mail ainda vale, e por que não vale (D47).
 *
 * Um tipo para os dois links: confirmação e redefinição são conferidas do mesmo jeito, e pelo
 * mesmo motivo — abrir a URL não pode gastá-la.
 */
export type LinkStatus = Schemas['LinkView'];

/**
 * O app mobile (#139, D68): o login nativo troca uma prova de identidade por um token, que o app
 * guarda no `expo-secure-store` e manda em `Authorization: Bearer`.
 */
export type MobileToken = Schemas['MobileTokenView'];
export type MobilePasswordRequest = Schemas['MobilePasswordRequest'];
export type MobileGoogleRequest = Schemas['MobileGoogleRequest'];
export type MobileAppleRequest = Schemas['MobileAppleRequest'];
/** Versão mínima do app que a API atende. Nula quando qualquer versão serve. */
export type AppVersion = Schemas['AppVersionView'];

/**
 * As contas do sistema, vistas por quem administra (#89, #90).
 *
 * É a primeira resposta do app que carrega dado pessoal de outras pessoas — o que entra nela está
 * registrado em `docs/privacidade/coleta-de-uso.md`.
 */
export type AdminUserView = Schemas['AdminUserView'];
export type AdminUserPage = Schemas['AdminUserPage'];
/** Estado de acesso da conta: `APROVADO` usa o app, `RECUSADO` está bloqueada (#90). */
export type AccessStatus = NonNullable<AdminUserView['accessStatus']>;

/**
 * O painel de uso do app (#85, D50).
 *
 * Agregado e de ninguém: não há um campo aqui que identifique uma pessoa, e essa ausência é o que
 * mantém verdadeiro o desenho de privacidade da coleta — ver `docs/privacidade/coleta-de-uso.md`.
 */
export type PanelView = Schemas['PanelView'];
export type PanelAccessSeries = Schemas['AccessSeries'];
export type PanelAccessPoint = Schemas['AccessPoint'];
export type PanelFunnelStep = Schemas['FunnelStep'];
export type PanelSlice = Schemas['Slice'];
export type PanelProfile = Schemas['Profile'];
export type PanelAccountTotals = Schemas['AccountTotals'];

/**
 * A saúde do site (#86).
 *
 * Agregado como o painel de uso, e pela mesma razão: não há aqui campo que identifique pessoa.
 * O que ele **não** responde é se o site ficou fora do ar — app parado não escreve estatística, e
 * essa pergunta é da verificação externa (`.github/workflows/saude.yml`).
 */
export type HealthView = Schemas['HealthView'];
export type HealthPoint = Schemas['HealthPoint'];
export type HealthRoute = Schemas['RouteHealth'];
export type HealthStart = Schemas['StartView'];

/**
 * O que a coleta de uso manda a cada mudança de rota (#84, D50).
 *
 * A lista é curta porque o servidor não confia no cliente: dispositivo, navegador, sistema,
 * idioma e país são derivados da própria requisição, e os eventos de funil são emitidos pelo
 * backend. O que o navegador manda é só o que só ele sabe.
 */
export type UsageEventRequest = Schemas['EventRequest'];

export type FeedbackRequest = Schemas['FeedbackRequest'];
export type FeedbackView = Schemas['FeedbackView'];
export type FeedbackList = Schemas['FeedbackList'];
export type FeedbackStatusRequest = Schemas['FeedbackStatusRequest'];
/** Assunto do feedback — o que o formulário oferece para escolher. */
export type FeedbackCategory = NonNullable<FeedbackRequest['category']>;
/** Estado de um feedback na fila do dono. */
export type FeedbackStatus = NonNullable<FeedbackStatusRequest['status']>;

export type { components, paths } from '../generated/api.ts';

/**
 * Mapa de posições (#194, D76): vem dentro da árvore (`TreeView.positions`), e cada nó diz as
 * próprias posições em `positionCodes`.
 */
export type CurriculumPosition = Schemas['PositionView'];

/**
 * Requisitos de graduação como checklist pessoal, em grupos (#196, D78; #223, D80): o texto que a academia de quem usa
 * entregou, colado pela própria pessoa. O status de cada requisito é derivado no servidor.
 */
export type RequirementChecklist = Schemas['ChecklistView'];
export type RequirementGroup = Schemas['RequirementGroupView'];
export type Requirement = Schemas['RequirementView'];
export type RequirementLevel = Schemas['LevelRequest']['level'];
export type RequirementLinkedNode = Schemas['LinkedNodeView'];
export type RequirementImportRequest = Schemas['ImportRequest'];
export type RequirementPatch = Schemas['RequirementPatch'];
