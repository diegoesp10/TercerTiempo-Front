import { http, httpBlob, mediaBaseUrl, prefetch, sessionCall } from './http';
import { reschedulesApi } from './reschedules';
import type {
  ApprovePassRequest,
  ClubPassPricesDto,
  ClubPassRequestDto,
  ClubPayoutsDto,
  PayoutOnboardingDto,
  CreateMatchPassRequest,
  GiveableSquadDto,
  GivenPassesDto,
  MatchPassDto,
  MatchPassesDto,
  MatchPassPriceDto,
  MyPassDto,
  MyPassesDto,
  MyPassRequestDto,
  PassAccessRequest,
  PassEarningsDto,
  PassPreviewDto,
  PassRecipientDto,
  AccountDto,
  VerificationEmailDto,
  AccountVerifiedDto,
  AppointmentDto,
  AuthResponse,
  BeginVideoUploadRequest,
  ClubCatalogDto,
  ClubAlertsDto,
  AlertKind,
  PushConfigDto,
  PushDeviceCheckDto,
  PushDeviceRequest,
  PushRenewRequest,
  PushSettingsDto,
  PushSubscriptionRequest,
  PushTestDto,
  MatchOfficialsDto,
  CommentCheckDto,
  LeaguePredictionDto,
  LeaguePredictionEvolutionDto,
  OfficialDuty,
  PendingRefereeRatingDto,
  RefereeCategoryDto,
  RefereeCategoryListDto,
  RefereeSort,
  RefereeDetailDto,
  SortOrder,
  ClubDto,
  ClubSquadDto,
  CoachDto,
  CoachProfileDto,
  CompetitionDto,
  CompetitionMatchdayDto,
  CreateAppointmentRequest,
  InjuryDocumentDto,
  InjuryDocumentKind,
  InjuryDto,
  InjuryOccasionDto,
  InjuryProposalDto,
  InjuryRequest,
  MatchInjuryDto,
  PlayerInjuryHistoryDto,
  RelapseRequest,
  InjuryTypeDto,
  BodySiteDto,
  JoinSquadAsPlayerRequest,
  LeagueTableDto,
  BillingInterval,
  LicenseCheckoutDto,
  IndividualLicenseDto,
  FollowDto,
  FollowRequest,
  FollowTargetsDto,
  ExerciseCopyRequest,
  ExercisesCopiedDto,
  PlannedSessionDto,
  PlannedSessionRequest,
  LicensingCatalogDto,
  LicensingStatusDto,
  LoginRequest,
  ChangePasswordRequest,
  ForgotPasswordRequest,
  PasswordResetLinkDto,
  PasswordStatusDto,
  ResetPasswordRequest,
  MatchDetailDto,
  MatchDto,
  MatchPreviewDto,
  MatchSheetDto,
  MatchSheetEntryInput,
  ApplyVideoAnalysisRequest,
  ApplyVideoAnalysisResultDto,
  MatchVideoAnalysisDto,
  VideoAnalysisStampDto,
  TeamProfileDto,
  MatchVideoDto,
  MatchVideoProgressDto,
  PresencePulseDto,
  OfficialSheetDto,
  PerformanceWithMatchDto,
  PlayerDashboardDto,
  PlayerDto,
  RegisterRequest,
  ResolveSuggestionRequest,
  RosterEntryDetailDto,
  RosterEntryDto,
  RosterEntryRequest,
  SheetComparisonDto,
  SquadDetailDto,
  RegistrationOptionsDto,
  SeasonYearDto,
  CookiePolicyDto,
  ConsentDto,
  ConsentAction,
  ClubInvitationLookupDto,
  SquadInviteDto,
  SquadMatchDto,
  SquadPlayerDto,
  SquadPlayerProfileDto,
  LeagueComparisonDto,
  Position,
  SquadPlayerRequest,
  SquadSeasonTableDto,
  SquadDisciplineDto,
  SquadStatsDto,
  SquadSummaryDto,
  SquadTimelineDto,
  SquadVisibility,
  SuggestionDto,
  SuggestPerformanceRequest,
  TeamCrestImportDto,
  TeamDetailDto,
  ClubLicenseDto,
  ClubStorageCheckDto,
  ClubStorageDto,
  ClubStorageReportDto,
  SearchResultsDto,
  PlayerCardDto,
  SimulatedPaymentDto,
  SimulatedPaymentOutcome,
  SearchType,
  TeamSummaryDto,
  VideoPart,
  VideoTicketDto,
  VideoUploadDto,
  VideoViewCountDto,
  VideoViewersDto,
} from '@/types/api';
import type {
  AttendanceInput,
  CallUpRequest,
  CallUpResponse,
  PromoteTrialPlayerRequest,
  TrialPlayerDto,
  TrialPlayerRequest,
  TrainingTrialPlayerRequest,
  CallUpSummaryDto,
  CallUpStampDto,
  ExerciseDto,
  ExerciseRequest,
  MatchCallUpDto,
  MyCallUpDto,
  SquadGroundsDto,
  MyTrainingDto,
  TrainingCatalogDto,
  TrainingItemInput,
  TrainingRequest,
  TrainingSessionDto,
  SquadAgendaItemDto,
  TrainingSummaryDto,
  MyTrainingAttendanceDto,
  SquadTrainingAttendanceDto,
} from '@/types/trainings';
import type {
  BoxOfficeDto,
  BoxOfficeEntriesResultDto,
  BoxOfficeOperationInput,
  BoxOfficeStampDto,
  BoxOfficeTarget,
  ClubAttendanceDto,
  MatchAttendanceDto,
  MatchAttendanceRequest,
  OwnMatchRequest,
  TicketTypeInput,
} from '@/types/attendance';
import type { ClubAgendaDto } from '@/types/clubAgenda';

/** «?a=1&b=2» con los valores que haya (vacío si no hay ninguno). */
function qs(params: Record<string, string | null | undefined>): string {
  const query = new URLSearchParams(Object.entries(params).filter((entry): entry is [string, string] => !!entry[1])).toString();
  return query ? `?${query}` : '';
}

/** Listas de referencia (competiciones, catálogo de clubes): cambian con la sincronización diaria, no al navegar. */
const REFERENCE_CACHE_MS = 5 * 60_000;
// Pestañas que se abren y cierran (acta interna): volver a una en el mismo minuto no repite la petición. Cualquier
// escritura vacía la caché, así que lo propio que se cambie se ve enseguida.
const TAB_CACHE_MS = 60_000;
/** Cálculos de una plantilla que comparten varias pestañas (estadísticas y comparador): cualquier cambio guardado los invalida. */
const SQUAD_READ_CACHE_MS = 30_000;
// Páginas a las que se vuelve (ficha del equipo, la plantilla y sus partidos, la página del partido): al volver se pintan
// al momento con la respuesta anterior y se revalidan por detrás (useAsync con `revalidate`).
const PAGE_STALE_MS = 5 * 60_000;

const boxOfficePath = (target: BoxOfficeTarget) =>
  target.kind === 'club'
    ? `/api/clubs/me/attendance/matches/${target.matchId}/box-office`
    : `/api/box-office/${encodeURIComponent(target.token)}`;

export const api = {
  /** Lo que una página va a pedir en cuanto llegue su primera respuesta: sale ya, a la vez (prefetch en http.ts). */
  prefetch: {
    officialSheet: (matchId: string) => prefetch(`/api/matches/${matchId}/official-sheet`),
    squad: (squadId: string) => prefetch(`/api/squads/${squadId}`),
    callUp: (squadId: string, matchId: string) => prefetch(`/api/squads/${squadId}/matches/${matchId}/callup`),
    grounds: (squadId: string) => prefetch(`/api/squads/${squadId}/grounds`),
  },
  privacy: {
    /** Política de cookies vigente con su catálogo. */
    cookies: () => http<CookiePolicyDto>('/api/cookies', { silent: true }),
    consent: (visitorId: string, action: ConsentAction, analytics: boolean) =>
      http<ConsentDto>('/api/cookies/consent', { method: 'POST', body: { visitorId, action, analytics }, silent: true, keepCache: true }),
  },
  seasons: {
    /** Temporadas de la app, de la más reciente a la más antigua (la actual marcada). */
    list: () => http<SeasonYearDto[]>('/api/seasons', { silent: true, cacheMs: 300_000, reference: true }),
  },
  auth: {
    register: (body: RegisterRequest) => http<AuthResponse>('/api/auth/register', { method: 'POST', body }),
    invite: (inviteCode: string) => http<SquadInviteDto>(`/api/auth/invite/${encodeURIComponent(inviteCode.trim())}`),
    login: (body: LoginRequest) => http<AuthResponse>('/api/auth/login', { method: 'POST', body }),
    // Al arrancar y al entrar en algunos paneles: dentro de unos segundos vale la misma (tras guardar algo se vuelve a pedir).
    // Sin una sesión que valga, null (204), no un 401: así se comprueba la guardada al abrir la web.
    me: () => http<AccountDto | null>('/api/auth/me', { cacheMs: 10_000 }),
    /** Último cambio de contraseña y si ya se puede volver a cambiar (uno cada 24 h). */
    passwordStatus: () => http<PasswordStatusDto>('/api/auth/password', { silent: true }),
    changePassword: (body: ChangePasswordRequest) => http<AuthResponse>('/api/auth/password', { method: 'PUT', body }),
    /** Manda el enlace para poner una contraseña nueva: la API responde igual (202) exista o no la cuenta. */
    forgotPassword: (body: ForgotPasswordRequest) =>
      http<null>('/api/auth/password/forgot', { method: 'POST', body, anonymous: true }),
    /** Si el enlace del correo aún vale (sin gastarlo) y de qué cuenta es. El token va en el cuerpo, nunca en la dirección. */
    checkPasswordReset: (token: string) =>
      http<PasswordResetLinkDto>('/api/auth/password/reset/check', { method: 'POST', body: { token }, anonymous: true }),
    /** Pone la contraseña nueva con el enlace: la API cierra todas las sesiones de la cuenta y no abre ninguna. */
    resetPassword: (body: ResetPasswordRequest) =>
      http<null>('/api/auth/password/reset', { method: 'POST', body, anonymous: true }),
    /** Verifica la cuenta con el enlace del correo del alta (sin sesión: se abre desde el programa de correo). */
    verifyAccount: (token: string) =>
      http<AccountVerifiedDto>('/api/auth/verify', { method: 'POST', body: { token }, anonymous: true, silent: true }),
    /** Vuelve a mandar a la cuenta el correo para verificarla (uno cada 2 minutos y 5 al día). */
    resendVerification: () => http<VerificationEmailDto>('/api/auth/verification', { method: 'POST', silent: true }),
    /** Token nuevo con la cookie de la sesión (que se cambia por otra); null si ya no hay sesión que renovar. */
    refresh: () => sessionCall<AuthResponse>('/api/auth/refresh'),
    /** Cierra la sesión en el servidor (con la cookie o, si no llega, con el token que aún vale). */
    logout: (token?: string) => sessionCall<void>('/api/auth/logout', token).then(() => undefined),
    /** Si el alta de clubes exige invitación (beta cerrada). */
    registrationOptions: () => http<RegistrationOptionsDto>('/api/auth/registration-options', { silent: true, cacheMs: 300_000, reference: true }),
    /** Para qué club es una invitación de la beta (404 si no vale). */
    clubInvitation: (code: string) =>
      http<ClubInvitationLookupDto>(`/api/auth/club-invitation/${encodeURIComponent(code.trim())}`, { silent: true }),
  },

  /** Lo que puede hacer un jugador: vincularse a su ficha y consultar sus números. */
  players: {
    invite: (inviteCode: string) => http<SquadInviteDto>(`/api/players/me/invite/${encodeURIComponent(inviteCode.trim())}`),
    joinSquad: (body: JoinSquadAsPlayerRequest) => http<PlayerDto>('/api/players/me/squad', { method: 'POST', body }),
    leaveSquad: () => http<PlayerDto>('/api/players/me/squad', { method: 'DELETE' }),
    uploadPhoto: (file: File) => {
      const body = new FormData();
      body.append('file', file, file.name);
      return http<PlayerDto>('/api/players/me/photo', { method: 'PUT', body });
    },
    deletePhoto: () => http<PlayerDto>('/api/players/me/photo', { method: 'DELETE' }),
    /** Perfil completo visible para cualquier cuenta con sesión (true) o solo para tu club y tu plantilla (false). */
    setPublicProfile: (isPublic: boolean) => http<PlayerDto>('/api/players/me/public-profile', { method: 'PUT', body: { public: isPublic } }),
    dashboard: () => http<PlayerDashboardDto>('/api/players/me/dashboard'),
    performances: () => http<PerformanceWithMatchDto[]>('/api/players/me/performances'),
    /** Propone corregir o crear su línea del acta de un partido; la decide su club o su cuerpo técnico. */
    suggest: (body: SuggestPerformanceRequest) => http<SuggestionDto>('/api/players/me/suggestions', { method: 'POST', body }),
    suggestions: () => http<SuggestionDto[]>('/api/players/me/suggestions'),
  },

  /** Técnicos: su perfil (lo ve cualquier cuenta con sesión), su foto y los códigos de acceso que les entrega su club. */
  coaches: {
    redeem: (accessCode: string) => http<CoachDto>('/api/coaches/me/appointments/redeem', { method: 'POST', body: { accessCode } }),
    profile: (coachId: string) => http<CoachProfileDto>(`/api/coaches/${coachId}`),
    uploadPhoto: (file: File) => {
      const body = new FormData();
      body.append('file', file, file.name);
      return http<CoachDto>('/api/coaches/me/photo', { method: 'PUT', body });
    },
    deletePhoto: () => http<CoachDto>('/api/coaches/me/photo', { method: 'DELETE' }),
  },

  /** Clubes: sus equipos y los nombramientos de sus técnicos. */
  clubs: {
    catalog: (search?: string) => http<ClubCatalogDto[]>(`/api/clubs/catalog${search ? `?search=${encodeURIComponent(search)}` : ''}`, { cacheMs: REFERENCE_CACHE_MS }),
    me: () => http<ClubDto>('/api/clubs/me'),
    addTeam: (teamId: string) => http<ClubDto>('/api/clubs/me/teams', { method: 'POST', body: { teamId } }),
    removeTeam: (teamId: string) => http<ClubDto>(`/api/clubs/me/teams/${teamId}`, { method: 'DELETE' }),
    /** Plantilla del equipo en la temporada del partido (o en la que se está viendo); la crea si no existe. */
    openSquad: (teamId: string, matchId?: string) =>
      http<ClubSquadDto>(`/api/clubs/me/teams/${teamId}/squad`, { method: 'POST', body: { matchId: matchId ?? null } }),
    /** Medidas del terreno de juego (metros); los dos a null para quitarlas. Las usa el analizador de vídeo. */
    setTeamPitch: (teamId: string, lengthM: number | null, widthM: number | null) =>
      http<TeamProfileDto>(`/api/clubs/me/teams/${teamId}/pitch`, { method: 'PUT', body: { lengthM, widthM } }),
    addRosterEntry: (teamId: string, body: RosterEntryRequest) => http<RosterEntryDto[]>(`/api/clubs/me/teams/${teamId}/roster`, { method: 'POST', body }),
    updateRosterEntry: (teamId: string, entryId: string, body: RosterEntryRequest) =>
      http<RosterEntryDto[]>(`/api/clubs/me/teams/${teamId}/roster/${entryId}`, { method: 'PUT', body }),
    removeRosterEntry: (teamId: string, entryId: string) => http<RosterEntryDto[]>(`/api/clubs/me/teams/${teamId}/roster/${entryId}`, { method: 'DELETE' }),
    rosterEntry: (teamId: string, entryId: string) => http<RosterEntryDetailDto>(`/api/clubs/me/teams/${teamId}/roster/${entryId}`),
    uploadRosterPhoto: (teamId: string, entryId: string, file: File) => {
      const body = new FormData();
      body.append('file', file);
      return http<RosterEntryDto[]>(`/api/clubs/me/teams/${teamId}/roster/${entryId}/photo`, { method: 'PUT', body });
    },
    uploadTeamCrest: (teamId: string, file: File) => {
      const body = new FormData();
      body.append('file', file);
      return http<TeamCrestImportDto>(`/api/clubs/me/teams/${teamId}/crest`, { method: 'PUT', body });
    },
    createAppointment: (body: CreateAppointmentRequest) => http<AppointmentDto>('/api/clubs/me/appointments', { method: 'POST', body }),
    updateAppointment: (appointmentId: string, validUntil: string) =>
      http<AppointmentDto>(`/api/clubs/me/appointments/${appointmentId}`, { method: 'PUT', body: { validUntil } }),
    revokeAppointment: (appointmentId: string) => http<AppointmentDto>(`/api/clubs/me/appointments/${appointmentId}`, { method: 'DELETE' }),
  },

  /** Gestión de plantillas por el cuerpo técnico (las lecturas también valen para jugadores vinculados y plantillas públicas). */
  squads: {
    mine: () => http<SquadSummaryDto[]>('/api/squads/mine'),
    get: (squadId: string) => http<SquadDetailDto>(`/api/squads/${squadId}`, { staleMs: PAGE_STALE_MS }),
    addPlayer: (squadId: string, body: SquadPlayerRequest) =>
      http<SquadPlayerDto>(`/api/squads/${squadId}/players`, { method: 'POST', body }),
    updatePlayer: (squadId: string, squadPlayerId: string, body: SquadPlayerRequest) =>
      http<SquadPlayerDto>(`/api/squads/${squadId}/players/${squadPlayerId}`, { method: 'PUT', body }),
    removePlayer: (squadId: string, squadPlayerId: string) =>
      http<SquadPlayerDto>(`/api/squads/${squadId}/players/${squadPlayerId}`, { method: 'DELETE' }),
    reinstatePlayer: (squadId: string, squadPlayerId: string) =>
      http<SquadPlayerDto>(`/api/squads/${squadId}/players/${squadPlayerId}/reinstate`, { method: 'POST' }),
    importRoster: (squadId: string) => http<SquadDetailDto>(`/api/squads/${squadId}/players/import`, { method: 'POST' }),
    setVisibility: (squadId: string, visibility: SquadVisibility) =>
      http<SquadDetailDto>(`/api/squads/${squadId}/visibility`, { method: 'PUT', body: { visibility } }),
    setCallUpSize: (squadId: string, size: number | null) =>
      http<SquadDetailDto>(`/api/squads/${squadId}/call-up-size`, { method: 'PUT', body: { size } }),
    generatePlayerInviteCode: (squadId: string, squadPlayerId: string) =>
      http<SquadDetailDto>(`/api/squads/${squadId}/players/${squadPlayerId}/invite-code`, { method: 'POST' }),
    matches: (squadId: string) => http<SquadMatchDto[]>(`/api/squads/${squadId}/matches`, { staleMs: PAGE_STALE_MS }),
    sheet: (squadId: string, matchId: string) => http<MatchSheetDto>(`/api/squads/${squadId}/matches/${matchId}/sheet`),
    recordSheet: (squadId: string, matchId: string, entries: MatchSheetEntryInput[]) =>
      http<MatchSheetDto>(`/api/squads/${squadId}/matches/${matchId}/sheet`, { method: 'PUT', body: { entries } }),
    /** Propuesta de acta interna que sale del vídeo del partido (estado del análisis, calidad, equipos y jugadores seguidos). */
    videoAnalysis: (squadId: string, matchId: string, silent = false) =>
      http<MatchVideoAnalysisDto>(`/api/squads/${squadId}/matches/${matchId}/video-analysis`, { silent }),
    /** Solo la huella, cada pocos segundos mientras se analiza: si cambia, se vuelve a pedir el análisis entero. */
    videoAnalysisStamp: (squadId: string, matchId: string) =>
      http<VideoAnalysisStampDto>(`/api/squads/${squadId}/matches/${matchId}/video-analysis/stamp`, { silent: true }),
    /** Analiza (o vuelve a analizar) el vídeo indicado, o todos los de la plantilla en el partido. */
    requestVideoAnalysis: (squadId: string, matchId: string, videoId?: string) =>
      http<MatchVideoAnalysisDto>(`/api/squads/${squadId}/matches/${matchId}/video-analysis`, { method: 'POST', body: { videoId: videoId ?? null } }),
    /** Cancela lo que está en cola o analizándose del vídeo indicado (o de todos); 409 (video_analysis.not_active) si no hay nada. */
    cancelVideoAnalysis: (squadId: string, matchId: string, videoId?: string) =>
      http<MatchVideoAnalysisDto>(`/api/squads/${squadId}/matches/${matchId}/video-analysis/cancel`, { method: 'POST', body: { videoId: videoId ?? null } }),
    /** Pausa lo que está en cola o analizándose (espera donde va sin perder nada); 422 (video_analysis.not_pausable) si no hay nada. */
    pauseVideoAnalysis: (squadId: string, matchId: string, videoId?: string) =>
      http<MatchVideoAnalysisDto>(`/api/squads/${squadId}/matches/${matchId}/video-analysis/pause`, { method: 'POST', body: { videoId: videoId ?? null } }),
    /** Reanuda lo que está en pausa; 422 (video_analysis.not_paused) si no hay nada. */
    resumeVideoAnalysis: (squadId: string, matchId: string, videoId?: string) =>
      http<MatchVideoAnalysisDto>(`/api/squads/${squadId}/matches/${matchId}/video-analysis/resume`, { method: 'POST', body: { videoId: videoId ?? null } }),
    /** Vuelca al acta lo aceptado; 409 (video_analysis.overwrite) si pisa datos y no va confirmado. */
    applyVideoAnalysis: (squadId: string, matchId: string, body: ApplyVideoAnalysisRequest) =>
      http<ApplyVideoAnalysisResultDto>(`/api/squads/${squadId}/matches/${matchId}/video-analysis/apply`, { method: 'POST', body }),
    /** Compara con el acta guardada; las descargas pendientes las gestiona el backend. */
    compareSheet: (squadId: string, matchId: string) =>
      http<SheetComparisonDto>(`/api/squads/${squadId}/matches/${matchId}/sheet/comparison`),
    stats: (squadId: string) => http<SquadStatsDto>(`/api/squads/${squadId}/stats`, { cacheMs: SQUAD_READ_CACHE_MS }),
    seasonTable: (squadId: string) => http<SquadSeasonTableDto>(`/api/squads/${squadId}/season-table`, { cacheMs: SQUAD_READ_CACHE_MS }),
    /** Apercibidos y sancionados para el próximo partido de liga, y las tarjetas del cuerpo técnico. */
    discipline: (squadId: string) => http<SquadDisciplineDto>(`/api/squads/${squadId}/discipline`, { cacheMs: SQUAD_READ_CACHE_MS }),
    suggestions: (squadId: string) => http<SuggestionDto[]>(`/api/squads/${squadId}/suggestions`),
    resolveSuggestion: (squadId: string, suggestionId: string, body: ResolveSuggestionRequest) =>
      http<SuggestionDto[]>(`/api/squads/${squadId}/suggestions/${suggestionId}/resolve`, { method: 'POST', body }),
    playerProfile: (squadId: string, squadPlayerId: string) =>
      http<SquadPlayerProfileDto>(`/api/squads/${squadId}/players/${squadPlayerId}/profile`),
    /** El jugador frente a los de su puesto (o el de `as`) en la liga. */
    leagueComparison: (squadId: string, squadPlayerId: string, as?: Position | null) =>
      http<LeagueComparisonDto>(`/api/squads/${squadId}/players/${squadPlayerId}/league${as ? `?as=${as}` : ''}`, { staleMs: SQUAD_READ_CACHE_MS }),
    timeline: (squadId: string) => http<SquadTimelineDto>(`/api/squads/${squadId}/timeline`, { cacheMs: SQUAD_READ_CACHE_MS }),
    injuryTypes: () => http<InjuryTypeDto[]>('/api/squads/injury-types', { cacheMs: 60 * 60_000, reference: true }),
    // El catálogo de sitios del cuerpo (también los retirados, que enseñan las lesiones que ya los tienen).
    bodySites: () => http<BodySiteDto[]>('/api/squads/body-sites', { cacheMs: 60 * 60_000, reference: true }),
    injuries: (squadId: string) => http<InjuryDto[]>(`/api/squads/${squadId}/injuries`),
    // Partidos y entrenamientos ya empezados de la plantilla, los más recientes primero: dónde se pudo lesionar.
    injuryOccasions: (squadId: string) => http<InjuryOccasionDto[]>(`/api/squads/${squadId}/injury-occasions`),
    recordInjury: (squadId: string, body: InjuryRequest) => http<InjuryDto[]>(`/api/squads/${squadId}/injuries`, { method: 'POST', body }),
    updateInjury: (squadId: string, injuryId: string, body: InjuryRequest) => http<InjuryDto[]>(`/api/squads/${squadId}/injuries/${injuryId}`, { method: 'PUT', body }),
    closeInjury: (squadId: string, injuryId: string, returnedOn: string | null) =>
      http<InjuryDto[]>(`/api/squads/${squadId}/injuries/${injuryId}/close`, { method: 'POST', body: { returnedOn } }),
    reopenInjury: (squadId: string, injuryId: string) => http<InjuryDto[]>(`/api/squads/${squadId}/injuries/${injuryId}/reopen`, { method: 'POST' }),
    relapseInjury: (squadId: string, injuryId: string, body: RelapseRequest) =>
      http<InjuryDto[]>(`/api/squads/${squadId}/injuries/${injuryId}/relapse`, { method: 'POST', body }),
    playerInjuryHistory: (squadId: string, squadPlayerId: string) => http<PlayerInjuryHistoryDto>(`/api/squads/${squadId}/players/${squadPlayerId}/injuries`),
    deleteInjury: (squadId: string, injuryId: string) => http<InjuryDto[]>(`/api/squads/${squadId}/injuries/${injuryId}`, { method: 'DELETE' }),
    /** Posibles lesiones de las crónicas de los partidos: el club, el cuerpo técnico y el administrador (solo para leer). */
    injuryProposals: (squadId: string) => http<InjuryProposalDto[]>(`/api/squads/${squadId}/injury-proposals`, { silent: true }),
    dismissInjuryProposal: (squadId: string, proposalId: string) =>
      http<InjuryProposalDto[]>(`/api/squads/${squadId}/injury-proposals/${proposalId}/dismiss`, { method: 'POST' }),
    /** Lesiones de la plantilla en un partido, para sus sucesos (las posibles sin registrar, solo al club y al cuerpo técnico). */
    matchInjuries: (squadId: string, matchId: string) => http<MatchInjuryDto[]>(`/api/squads/${squadId}/matches/${matchId}/injuries`, { silent: true }),
    /** Prueba o informe de una lesión (PDF o imagen, hasta 15 MB): solo el club y el cuerpo técnico. */
    uploadInjuryDocument: (squadId: string, injuryId: string, file: File, kind: InjuryDocumentKind, note: string | null) => {
      const body = new FormData();
      body.append('file', file, file.name);
      body.append('kind', kind);
      if (note) body.append('note', note);
      return http<InjuryDto[]>(`/api/squads/${squadId}/injuries/${injuryId}/documents`, { method: 'POST', body });
    },
    /** Por la dirección del propio documento: en el historial, la lesión que pasó de temporada enseña también los de entonces. */
    deleteInjuryDocument: (document: InjuryDocumentDto) => http<InjuryDto[]>(document.url, { method: 'DELETE' }),
    /** El fichero de una prueba o un informe (con la sesión): el club, el cuerpo técnico y el propio jugador. */
    injuryDocumentFile: (document: InjuryDocumentDto) => httpBlob(document.url),
  },

  /**
   * Latido de la sesión (la lista de gente en sesión de la administración): la página en la que está la cuenta, o null
   * (204) si la API ya no acepta la sesión. Con `end` y el token de la sesión que se cierra, desaparece de la lista al momento.
   */
  presence: {
    ping: (path: string) => http<PresencePulseDto | null>('/api/presence', { method: 'POST', body: { path }, silent: true, keepCache: true }),
    end: (token: string) => http<void>('/api/presence', { method: 'DELETE', token, silent: true, keepCache: true }),
  },

  /** Buscador de toda la app (ligas, equipos, clubes, jugadores, partidos y tus plantillas); solo con sesión. */
  search: {
    query: (q: string, type: SearchType | null = null, limit = 6) =>
      http<SearchResultsDto>(`/api/search?q=${encodeURIComponent(q)}&limit=${limit}${type ? `&type=${type}` : ''}`, { silent: true, cacheMs: 30_000 }),
  },

  /** Árbitros y notas de los equipos (solo clubes y cuerpos técnicos con licencia). */
  referees: {
    // Públicas: van sin token. Los árbitros se buscan siempre dentro de una categoría.
    categories: () => http<RefereeCategoryDto[]>('/api/referees/categories', { anonymous: true, cacheMs: REFERENCE_CACHE_MS, reference: true }),
    /** take: solo los primeros en ese orden (la portada enseña 5 de una categoría que puede tener 150). */
    category: (category: string, filter: { duty?: OfficialDuty; search?: string; sort?: RefereeSort; order?: SortOrder; take?: number } = {}) => {
      const query = new URLSearchParams(
        Object.entries(filter).filter((entry): entry is [string, string | number] => !!entry[1]).map(([key, value]) => [key, String(value)]),
      ).toString();
      return http<RefereeCategoryListDto>(`/api/referees/categories/${encodeURIComponent(category)}${query ? `?${query}` : ''}`, { anonymous: true });
    },
    get: (refereeId: string) => http<RefereeDetailDto>(`/api/referees/${refereeId}`, { anonymous: true }),
    pending: () => http<PendingRefereeRatingDto[]>('/api/referees/pending', { silent: true }),
    checkComment: (text: string) => http<CommentCheckDto>('/api/referees/comments/check', { method: 'POST', body: { text }, silent: true, keepCache: true }),
    matchOfficials: (matchId: string) => http<MatchOfficialsDto>(`/api/matches/${matchId}/officials`, { cacheMs: TAB_CACHE_MS }),
    rate: (matchId: string, refereeId: string, body: { score: number | null; comment: string | null; teamId?: string | null; confirmed: true; noVote?: boolean }) =>
      http<MatchOfficialsDto>(`/api/matches/${matchId}/officials/${refereeId}/rating`, { method: 'PUT', body }),
    /** «No votado» para todo el equipo arbitral del partido al que el equipo aún no ha contestado. */
    noVote: (matchId: string, teamId: string | null) =>
      http<MatchOfficialsDto>(`/api/matches/${matchId}/officials/no-vote`, { method: 'POST', body: { teamId, confirmed: true } }),
  },

  /** Avisos de la campanita del club (solo cuentas de club). */
  /** Campanita de cualquier cuenta: club (licencia, solicitudes), jugador (convocatorias) y cuerpo técnico (bajas y ausencias). */
  alerts: {
    mine: () => http<ClubAlertsDto>('/api/alerts', { silent: true }),
    read: (alertId: string) => http<ClubAlertsDto>(`/api/alerts/${alertId}/read`, { method: 'POST', silent: true, keepCache: true }),
    readAll: () => http<ClubAlertsDto>('/api/alerts/read', { method: 'POST', silent: true, keepCache: true }),
    seen: (alertIds: string[]) =>
      http<ClubAlertsDto>('/api/alerts/seen', { method: 'POST', body: { alertIds }, silent: true, keepCache: true }),
  },

  /**
   * Notificaciones push de los avisos: la suscripción de cada navegador y los tipos de aviso que la cuenta quiere recibir
   * así. Desactivarlas y renovar la suscripción van sin sesión: basta con la suscripción y su secreto.
   */
  push: {
    config: () => http<PushConfigDto>('/api/push/config', { silent: true, anonymous: true }),
    settings: () => http<PushSettingsDto>('/api/push', { silent: true }),
    subscribe: (body: PushSubscriptionRequest) => http<PushSettingsDto>('/api/push/devices', { method: 'POST', body }),
    check: (body: PushDeviceRequest) => http<PushDeviceCheckDto>('/api/push/devices/check', { method: 'POST', body, silent: true }),
    removeDevice: (deviceId: string) => http<PushSettingsDto>(`/api/push/devices/${deviceId}`, { method: 'DELETE' }),
    unsubscribe: (body: PushDeviceRequest) => http<null>('/api/push/unsubscribe', { method: 'POST', body, silent: true, anonymous: true }),
    renew: (body: PushRenewRequest) => http<null>('/api/push/renew', { method: 'POST', body, silent: true, anonymous: true }),
    setKind: (kind: AlertKind, enabled: boolean) => http<PushSettingsDto>('/api/push/kinds', { method: 'PUT', body: { kind, enabled } }),
    test: (endpoint: string) => http<PushTestDto>('/api/push/test', { method: 'POST', body: { endpoint } }),
  },

  /** Preparación semanal del cuerpo técnico: biblioteca de ejercicios, entrenamientos con asistencia y convocatorias. */
  trainings: {
    catalog: () => http<TrainingCatalogDto>('/api/trainings/catalog', { cacheMs: REFERENCE_CACHE_MS, reference: true }),
    exercises: (squadId: string) => http<ExerciseDto[]>(`/api/squads/${squadId}/exercises`),
    createExercise: (squadId: string, body: ExerciseRequest) => http<ExerciseDto[]>(`/api/squads/${squadId}/exercises`, { method: 'POST', body }),
    updateExercise: (squadId: string, exerciseId: string, body: ExerciseRequest) =>
      http<ExerciseDto[]>(`/api/squads/${squadId}/exercises/${exerciseId}`, { method: 'PUT', body }),
    deleteExercise: (squadId: string, exerciseId: string) => http<ExerciseDto[]>(`/api/squads/${squadId}/exercises/${exerciseId}`, { method: 'DELETE' }),
    /** Sesiones entre dos días (YYYY-MM-DD, ambos incluidos). */
    list: (squadId: string, from: string, to: string) => http<TrainingSummaryDto[]>(`/api/squads/${squadId}/trainings?from=${from}&to=${to}`),
    /** Entrenamientos y partidos entre dos días (YYYY-MM-DD, ambos incluidos), cada uno con su tipo, para el calendario. */
    agenda: (squadId: string, from: string, to: string) => http<SquadAgendaItemDto[]>(`/api/squads/${squadId}/agenda?from=${from}&to=${to}`),
    get: (squadId: string, sessionId: string) => http<TrainingSessionDto>(`/api/squads/${squadId}/trainings/${sessionId}`),
    plan: (squadId: string, body: TrainingRequest) => http<TrainingSummaryDto[]>(`/api/squads/${squadId}/trainings`, { method: 'POST', body }),
    update: (squadId: string, sessionId: string, body: TrainingRequest) => http<TrainingSessionDto>(`/api/squads/${squadId}/trainings/${sessionId}`, { method: 'PUT', body }),
    setItems: (squadId: string, sessionId: string, items: TrainingItemInput[]) =>
      http<TrainingSessionDto>(`/api/squads/${squadId}/trainings/${sessionId}/items`, { method: 'PUT', body: { items } }),
    setAttendance: (squadId: string, sessionId: string, entries: AttendanceInput[]) =>
      http<TrainingSessionDto>(`/api/squads/${squadId}/trainings/${sessionId}/attendance`, { method: 'PUT', body: { entries } }),
    /** De una en una y solo si no ha acabado (lo ya entrenado no se borra). */
    remove: (squadId: string, sessionId: string) => http<boolean>(`/api/squads/${squadId}/trainings/${sessionId}`, { method: 'DELETE' }),
    /** Jugadores de prueba: sin ficha, se apuntan a las sesiones a las que vienen; con ficha pasan a la plantilla. */
    addTrialToTraining: (squadId: string, sessionId: string, body: TrainingTrialPlayerRequest) =>
      http<TrainingSessionDto>(`/api/squads/${squadId}/trainings/${sessionId}/trial-players`, { method: 'POST', body }),
    removeTrialFromTraining: (squadId: string, sessionId: string, trialPlayerId: string) =>
      http<TrainingSessionDto>(`/api/squads/${squadId}/trainings/${sessionId}/trial-players/${trialPlayerId}`, { method: 'DELETE' }),
    trialPlayers: (squadId: string) => http<TrialPlayerDto[]>(`/api/squads/${squadId}/trial-players`),
    createTrialPlayer: (squadId: string, body: TrialPlayerRequest) => http<TrialPlayerDto>(`/api/squads/${squadId}/trial-players`, { method: 'POST', body }),
    updateTrialPlayer: (squadId: string, trialPlayerId: string, body: TrialPlayerRequest) =>
      http<TrialPlayerDto>(`/api/squads/${squadId}/trial-players/${trialPlayerId}`, { method: 'PUT', body }),
    deleteTrialPlayer: (squadId: string, trialPlayerId: string) => http<boolean>(`/api/squads/${squadId}/trial-players/${trialPlayerId}`, { method: 'DELETE' }),
    promoteTrialPlayer: (squadId: string, trialPlayerId: string, body: PromoteTrialPlayerRequest) =>
      http<SquadPlayerDto>(`/api/squads/${squadId}/trial-players/${trialPlayerId}/promote`, { method: 'POST', body }),
    callUps: (squadId: string) => http<CallUpSummaryDto[]>(`/api/squads/${squadId}/callups`),
    /** silent: la recarga en segundo plano de la convocatoria abierta, sin barra de carga. */
    callUp: (squadId: string, matchId: string, silent = false) =>
      http<MatchCallUpDto>(`/api/squads/${squadId}/matches/${matchId}/callup`, { silent }),
    /** Solo la huella, cada pocos segundos mientras la convocatoria está abierta: si cambia, se vuelve a pedir entera. */
    callUpStamp: (squadId: string, matchId: string) =>
      http<CallUpStampDto>(`/api/squads/${squadId}/matches/${matchId}/callup/stamp`, { silent: true }),
    saveCallUp: (squadId: string, matchId: string, body: CallUpRequest) =>
      http<MatchCallUpDto>(`/api/squads/${squadId}/matches/${matchId}/callup`, { method: 'PUT', body }),
    grounds: (squadId: string) => http<SquadGroundsDto>(`/api/squads/${squadId}/grounds`),
    resendCallUp: (squadId: string, matchId: string) =>
      http<MatchCallUpDto>(`/api/squads/${squadId}/matches/${matchId}/callup/resend`, { method: 'POST' }),
    /** Lado del jugador. */
    mine: () => http<MyTrainingDto[]>('/api/players/me/trainings'),
    /** Entrenamientos hechos por cada jugador de la plantilla (o por uno), entre dos fechas o en toda la temporada. */
    squadAttendance: (squadId: string, filter: { from?: string | null; to?: string | null; squadPlayerId?: string | null } = {}) =>
      http<SquadTrainingAttendanceDto>(`/api/squads/${squadId}/trainings/attendance${qs({ from: filter.from, to: filter.to, squadPlayerId: filter.squadPlayerId })}`),
    /** Los del jugador que mira, de una temporada (squadId) o de todas. */
    myAttendance: (filter: { squadId?: string | null; from?: string | null; to?: string | null } = {}) =>
      http<MyTrainingAttendanceDto>(`/api/players/me/trainings/attendance${qs({ squadId: filter.squadId, from: filter.from, to: filter.to })}`),
    reportAbsence: (sessionId: string, willMiss: boolean, reason: string | null) =>
      http<TrainingSessionDto>(`/api/players/me/trainings/${sessionId}/absence`, { method: 'PUT', body: { willMiss, reason } }),
    myCallUps: () => http<MyCallUpDto[]>('/api/players/me/callups'),
    respondCallUp: (callUpId: string, response: CallUpResponse) =>
      http<MyCallUpDto>(`/api/players/me/callups/${callUpId}/response`, { method: 'PUT', body: { response } }),
    /** Doble check: la abre el jugador. Sin barra de carga, va en segundo plano. */
    markCallUpSeen: (callUpId: string) => http<MyCallUpDto>(`/api/players/me/callups/${callUpId}/seen`, { method: 'PUT', silent: true, keepCache: true }),
  },

  /** Licencia del club (primer equipo y filiales): estado de la cuenta, la licencia del club y pago (simulado de momento). */
  licensing: {
    // La banda de la cabecera, el panel del club y la página de planes la piden a la vez: una sola petición cada medio minuto
    // (cualquier cambio de la licencia, como cualquier escritura, la vuelve a pedir).
    status: () => http<LicensingStatusDto>('/api/licensing/status', { silent: true, cacheMs: 30_000 }),
    club: () => http<ClubLicenseDto>('/api/licensing/club'),
    /** Precios de la licencia de club y de cada técnico (público). */
    plans: () => http<LicensingCatalogDto>('/api/licensing/plans', { silent: true }),
    /** Contratar la licencia de club, con los técnicos que se quieran ya (0 = solo el club). */
    beginCheckout: (interval: BillingInterval, staffSeats: number) =>
      http<LicenseCheckoutDto>('/api/licensing/club/checkout', { method: 'POST', body: { interval, staffSeats } }),
    checkout: (sessionId: string) => http<LicenseCheckoutDto>(`/api/licensing/checkout/${encodeURIComponent(sessionId)}`),
    /** Pasarela simulada: el resultado de la tarjeta de prueba (nunca se envían los datos de la tarjeta). */
    simulatePayment: (sessionId: string, outcome: SimulatedPaymentOutcome) =>
      http<SimulatedPaymentDto>(`/api/licensing/checkout/${encodeURIComponent(sessionId)}/simulate`, { method: 'POST', body: { outcome } }),
    confirm: (sessionId: string) => http<ClubLicenseDto>(`/api/licensing/checkout/${encodeURIComponent(sessionId)}/confirm`, { method: 'POST' }),
    /** Facturación de la próxima renovación (durante la prueba, ya). */
    changeRenewal: (interval: BillingInterval) =>
      http<ClubLicenseDto>('/api/licensing/club/renewal', { method: 'PUT', body: { interval } }),
    /** Licencias de técnico del club: las que se añaden valen ya (cobro proporcional); las que se quitan, al renovar. */
    changeStaffSeats: (staffSeats: number) =>
      http<ClubLicenseDto>('/api/licensing/club/staff-seats', { method: 'PUT', body: { staffSeats } }),
    /** Ampliaciones del espacio de vídeo del club: las que se añaden valen ya (cobro proporcional); las que se quitan, al renovar. */
    changeStoragePacks: (storagePacks: number) =>
      http<ClubLicenseDto>('/api/licensing/club/storage-packs', { method: 'PUT', body: { storagePacks } }),
    cancelRenewal: () => http<ClubLicenseDto>('/api/licensing/club/renewal/cancel', { method: 'POST' }),
    resumeRenewal: () => http<ClubLicenseDto>('/api/licensing/club/renewal/resume', { method: 'POST' }),
    /** Licencia individual del jugador o del entrenador (sus herramientas propias); la primera vez estrena la prueba. */
    mine: () => http<IndividualLicenseDto>('/api/licensing/me'),
    beginMyCheckout: (interval: BillingInterval) =>
      http<LicenseCheckoutDto>('/api/licensing/me/checkout', { method: 'POST', body: { interval } }),
    confirmMine: (sessionId: string) =>
      http<IndividualLicenseDto>(`/api/licensing/me/checkout/${encodeURIComponent(sessionId)}/confirm`, { method: 'POST' }),
    changeMyRenewal: (interval: BillingInterval) =>
      http<IndividualLicenseDto>('/api/licensing/me/renewal', { method: 'PUT', body: { interval } }),
    cancelMyRenewal: () => http<IndividualLicenseDto>('/api/licensing/me/renewal/cancel', { method: 'POST' }),
    resumeMyRenewal: () => http<IndividualLicenseDto>('/api/licensing/me/renewal/resume', { method: 'POST' }),
  },

  /**
   * Herramientas propias de las cuentas de jugador y de entrenador, con club o sin él: el seguimiento de equipos y
   * jugadores y, el entrenador, su biblioteca de ejercicios y su planificación. Solo tocan lo de quien pregunta.
   */
  personal: {
    follows: () => http<FollowDto[]>('/api/follows'),
    /** Para los botones «Seguir»: si se puede seguir y a quién se sigue ya. */
    followTargets: () => http<FollowTargetsDto>('/api/follows/targets', { silent: true, cacheMs: 30_000 }),
    follow: (body: FollowRequest) => http<FollowDto>('/api/follows', { method: 'POST', body }),
    setFollowNote: (followId: string, note: string | null) =>
      http<FollowDto>(`/api/follows/${followId}/note`, { method: 'PUT', body: { note } }),
    unfollow: (followId: string) => http<boolean>(`/api/follows/${followId}`, { method: 'DELETE' }),
    exercises: () => http<ExerciseDto[]>('/api/coaches/me/exercises'),
    createExercise: (body: ExerciseRequest) => http<ExerciseDto[]>('/api/coaches/me/exercises', { method: 'POST', body }),
    updateExercise: (exerciseId: string, body: ExerciseRequest) =>
      http<ExerciseDto[]>(`/api/coaches/me/exercises/${exerciseId}`, { method: 'PUT', body }),
    deleteExercise: (exerciseId: string) => http<ExerciseDto[]>(`/api/coaches/me/exercises/${exerciseId}`, { method: 'DELETE' }),
    /** De mi biblioteca a la de una plantilla de cuyo cuerpo técnico formo parte (devuelve la de la plantilla). */
    copyToSquad: (body: ExerciseCopyRequest) =>
      http<ExercisesCopiedDto>('/api/coaches/me/exercises/copy-to-squad', { method: 'POST', body }),
    /** De la biblioteca de una de mis plantillas a la mía (devuelve la mía). */
    copyFromSquad: (body: ExerciseCopyRequest) =>
      http<ExercisesCopiedDto>('/api/coaches/me/exercises/copy-from-squad', { method: 'POST', body }),
    /** Sesiones planificadas entre dos días (yyyy-mm-dd, ambos incluidos, como mucho 120 días). */
    planned: (from: string, to: string) => http<PlannedSessionDto[]>(`/api/coaches/me/planner${qs({ from, to })}`),
    plannedSession: (sessionId: string) => http<PlannedSessionDto>(`/api/coaches/me/planner/${sessionId}`),
    plan: (body: PlannedSessionRequest) => http<PlannedSessionDto>('/api/coaches/me/planner', { method: 'POST', body }),
    updatePlanned: (sessionId: string, body: PlannedSessionRequest) =>
      http<PlannedSessionDto>(`/api/coaches/me/planner/${sessionId}`, { method: 'PUT', body }),
    setPlannedItems: (sessionId: string, items: TrainingItemInput[]) =>
      http<PlannedSessionDto>(`/api/coaches/me/planner/${sessionId}/items`, { method: 'PUT', body: { items } }),
    deletePlanned: (sessionId: string) => http<boolean>(`/api/coaches/me/planner/${sessionId}`, { method: 'DELETE' }),
  },

  competitions: {
    list: () => http<CompetitionDto[]>('/api/competitions', { cacheMs: REFERENCE_CACHE_MS, reference: true }),
    /** Partidos de una jornada; sin número, la jornada en curso o la próxima. */
    matchday: (competitionId: string, matchday?: number | null) =>
      http<CompetitionMatchdayDto>(`/api/competitions/${competitionId}/matchdays/${matchday ?? 'current'}`),
  },
  teams: {
    list: (competitionId: string) => http<TeamSummaryDto[]>(`/api/teams?competitionId=${encodeURIComponent(competitionId)}`),
    /** Ficha de un jugador (con sesión): la básica siempre; la completa si es de tu club o la ha hecho pública. */
    playerCard: (teamId: string, entryId: string) => http<PlayerCardDto>(`/api/teams/${teamId}/roster/${entryId}`),
    get: (teamId: string) => http<TeamDetailDto>(`/api/teams/${teamId}`, { staleMs: PAGE_STALE_MS }),
    matches: (teamId: string) => http<MatchDto[]>(`/api/teams/${teamId}/matches`, { staleMs: PAGE_STALE_MS }),
  },
  matches: {
    get: (matchId: string) => http<MatchDetailDto>(`/api/matches/${matchId}`, { staleMs: PAGE_STALE_MS }),
    /** Acta pública del partido, de la federación (o por qué aún no está). */
    officialSheet: (matchId: string) =>
      http<OfficialSheetDto>(`/api/matches/${matchId}/official-sheet`),
    /** silent: sondeo mientras un vídeo se comprime, sin encender la barra de carga. */
    videos: (matchId: string, silent = false) => http<MatchVideoDto[]>(`/api/matches/${matchId}/videos`, { silent }),
    /** Solo el estado y el avance de los vídeos que se están comprimiendo (una consulta), para seguirlos sin pedir la lista. */
    videosProgress: (matchId: string, ids: string[]) =>
      http<MatchVideoProgressDto[]>(`/api/matches/${matchId}/videos/progress?${ids.map((id) => `id=${encodeURIComponent(id)}`).join('&')}`, { silent: true }),
    /** Previa con probabilidades y análisis del rival (solo cuerpo técnico). */
    preview: (matchId: string) => http<MatchPreviewDto>(`/api/matches/${matchId}/preview`, { cacheMs: TAB_CACHE_MS }),
  },
  /** Cambio de horario de un partido entre los dos equipos (club y técnicos con licencia), hasta mandarlo a la federación. */
  reschedules: reschedulesApi,
  /** Servicio de vídeo (rutas /media): subida, tickets, reproducción, descarga y borrado; la lista de vídeos de un partido la da la API. */
  videos: {
    upload: (squadId: string, matchId: string, file: File, title: string | null, part: VideoPart = 'Full') => {
      const body = new FormData();
      body.append('file', file, file.name);
      body.append('part', part);
      if (title) body.append('title', title);
      return http<MatchVideoDto>(`/media/squads/${squadId}/matches/${matchId}/video`, { method: 'POST', body });
    },
    /** Subida por trozos: beginUpload → uploadVideoChunk (api/videoUpload.ts) en orden → completeUpload. */
    beginUpload: (squadId: string, matchId: string, body: BeginVideoUploadRequest) =>
      http<VideoUploadDto>(`/media/squads/${squadId}/matches/${matchId}/video/uploads`, { method: 'POST', body }),
    uploadSession: (squadId: string, uploadId: string) => http<VideoUploadDto>(`/media/squads/${squadId}/video-uploads/${uploadId}`),
    completeUpload: (squadId: string, uploadId: string) => http<MatchVideoDto>(`/media/squads/${squadId}/video-uploads/${uploadId}/complete`, { method: 'POST' }),
    cancelUpload: (squadId: string, uploadId: string) => http<boolean>(`/media/squads/${squadId}/video-uploads/${uploadId}`, { method: 'DELETE' }),
    /** Espacio de vídeo que le queda al club de la plantilla (para saber antes de subir si el vídeo cabe). */
    squadSpace: (squadId: string) => http<ClubStorageDto>(`/media/squads/${squadId}/video-space`, { silent: true }),
    /** Espacio de vídeo del club con lo que ocupa cada equipo y cada vídeo (solo la cuenta del club). */
    clubStorage: () => http<ClubStorageReportDto>('/media/clubs/me/storage'),
    /** Comprueba con el almacén (Cloudflare R2) lo que ocupa de verdad cada equipo del club. */
    checkClubStorage: () => http<ClubStorageCheckDto>('/media/clubs/me/storage/check', { method: 'POST', keepCache: true }),
    ticket: (videoId: string) => http<VideoTicketDto>(`/media/videos/${videoId}/ticket`, { method: 'POST' }),
    /** Ticket para descargar el archivo: solo el club, el cuerpo técnico o un pase con descarga. */
    downloadTicket: (videoId: string) => http<VideoTicketDto>(`/media/videos/${videoId}/download-ticket`, { method: 'POST' }),
    remove: (videoId: string) => http<boolean>(`/media/videos/${videoId}`, { method: 'DELETE' }),
    /**
     * Apunta que quien mira ha visto el vídeo: lo manda el reproductor tras unos segundos reproduciéndolo, con el ticket con
     * el que lo abrió. Va por detrás y no vacía la caché de lecturas (solo cambia el contador).
     */
    recordView: (ticket: VideoTicketDto) =>
      http<VideoViewCountDto>(`/media/videos/${ticket.videoId}/views`, { method: 'POST', body: { ticket: ticket.ticket }, silent: true, keepCache: true }),
    /** Quién ha visto el vídeo: solo quien lo subió y el club del equipo (a los demás, 403). */
    viewers: (videoId: string) => http<VideoViewersDto>(`/media/videos/${videoId}/views`),
    /** URL que se pasa al reproductor (el ticket sustituye al JWT). */
    streamUrl: (ticket: VideoTicketDto) => `${mediaBaseUrl}/media/videos/${ticket.videoId}/stream?ticket=${encodeURIComponent(ticket.ticket)}`,
    downloadUrl: (ticket: VideoTicketDto) => `${mediaBaseUrl}/media/videos/${ticket.videoId}/download?ticket=${encodeURIComponent(ticket.ticket)}`,
  },
  /** Pases por partido: lo único que abre el acta interna y el vídeo a quien no es de la plantilla. */
  passes: {
    forMatch: (squadId: string, matchId: string) => http<MatchPassesDto>(`/api/squads/${squadId}/matches/${matchId}/passes`),
    create: (squadId: string, matchId: string, body: CreateMatchPassRequest) =>
      http<MatchPassDto>(`/api/squads/${squadId}/matches/${matchId}/passes`, { method: 'POST', body }),
    /** A qué cuenta se puede mandar un pase de esa plantilla (desde 2 letras; hasta 20). Lo usa el buscador mientras se escribe. */
    recipients: (squadId: string, q: string) =>
      http<PassRecipientDto[]>(`/api/squads/${squadId}/pass-recipients?q=${encodeURIComponent(q)}`, { silent: true }),
    revoke: (squadId: string, matchId: string, passId: string) =>
      http<MatchPassesDto>(`/api/squads/${squadId}/matches/${matchId}/passes/${passId}`, { method: 'DELETE' }),
    mine: () => http<MyPassesDto>('/api/passes/mine'),
    /** Los que ha dado la cuenta: el técnico, los suyos; el club, todos los de sus equipos, con quién los dio. */
    given: () => http<GivenPassesDto>('/api/passes/given'),
    /** Plantillas y partidos jugados de los que puede dar pases (se generan con `create`, con las mismas comprobaciones). */
    giveable: () => http<GiveableSquadDto[]>('/api/passes/giveable'),
    preview: (code: string) => http<PassPreviewDto>(`/api/passes/${encodeURIComponent(code)}`),
    redeem: (code: string) => http<MyPassDto>(`/api/passes/${encodeURIComponent(code)}/redeem`, { method: 'POST' }),
    request: (body: PassAccessRequest) => http<MyPassRequestDto>('/api/passes/requests', { method: 'POST', body }),
    cancelRequest: (requestId: string) => http<boolean>(`/api/passes/requests/${requestId}`, { method: 'DELETE' }),
    clubRequests: () => http<ClubPassRequestDto[]>('/api/clubs/me/passes/requests'),
    approve: (requestId: string, body: ApprovePassRequest) =>
      http<ClubPassRequestDto>(`/api/clubs/me/passes/requests/${requestId}/approve`, { method: 'POST', body }),
    reject: (requestId: string) => http<ClubPassRequestDto>(`/api/clubs/me/passes/requests/${requestId}/reject`, { method: 'POST' }),
    prices: () => http<ClubPassPricesDto>('/api/clubs/me/passes/prices'),
    setPrices: (sheetPriceCents: number, videoPriceCents: number) =>
      http<ClubPassPricesDto>('/api/clubs/me/passes/prices', { method: 'PUT', body: { sheetPriceCents, videoPriceCents } }),
    setMatchPrice: (squadId: string, matchId: string, sheetPriceCents: number | null, videoPriceCents: number | null) =>
      http<MatchPassPriceDto>(`/api/clubs/me/passes/prices/squads/${squadId}/matches/${matchId}`, { method: 'PUT', body: { sheetPriceCents, videoPriceCents } }),
    earnings: () => http<PassEarningsDto>('/api/clubs/me/passes/earnings'),
    /** Saldo del club con los pases: lo acumulado, sus cobros y los movimientos. */
    payouts: () => http<ClubPayoutsDto>('/api/clubs/me/payouts'),
    startPayoutAccount: () => http<PayoutOnboardingDto>('/api/clubs/me/payouts/account', { method: 'POST' }),
    /** «Cobrar»: todo el saldo a la cuenta de cobro del club. */
    requestPayout: () => http<ClubPayoutsDto>('/api/clubs/me/payouts', { method: 'POST' }),
  },
  /** Agenda de todos los equipos del club (entrenamientos y partidos de cada plantilla). Solo la cuenta de club. */
  clubAgenda: {
    get: (from: string, to: string, teamId?: string | null) => http<ClubAgendaDto>(`/api/clubs/me/agenda${qs({ from, to, teamId })}`),
  },
  /** Taquilla del club: personas y entradas de los partidos en casa de sus equipos. Solo la cuenta de club. */
  attendance: {
    get: (teamId?: string | null, silent = false) => http<ClubAttendanceDto>(`/api/clubs/me/attendance${qs({ teamId })}`, { silent }),
    /** Apuntar o corregir a mano (con la taquilla cerrada): las cifras quedan como vienen, con lo contado en la puerta dentro. */
    record: (matchId: string, body: MatchAttendanceRequest) =>
      http<MatchAttendanceDto>(`/api/clubs/me/attendance/matches/${matchId}`, { method: 'PUT', body }),
    remove: (matchId: string) => http<MatchAttendanceDto>(`/api/clubs/me/attendance/matches/${matchId}`, { method: 'DELETE' }),
    /** CSV para Excel (punto y coma, coma decimal): un renglón por tipo de entrada y el total al final. */
    // Sin partidos, toda la temporada (o la del equipo); con ellos, solo esos (matchId repetido).
    export: (teamId?: string | null, matchIds?: readonly string[] | null) => {
      const query = new URLSearchParams();
      if (teamId) query.set('teamId', teamId);
      for (const id of matchIds ?? []) query.append('matchId', id);
      const text = query.toString();
      return httpBlob(`/api/clubs/me/attendance/export${text ? `?${text}` : ''}`);
    },
    /** Partidos propios (amistosos, copa, torneos...): los que no trae la liga, para llevar su taquilla. Devuelven su fila. */
    createOwn: (body: OwnMatchRequest) => http<MatchAttendanceDto>('/api/clubs/me/attendance/own-matches', { method: 'POST', body }),
    updateOwn: (id: string, body: OwnMatchRequest) =>
      http<MatchAttendanceDto>(`/api/clubs/me/attendance/own-matches/${id}`, { method: 'PUT', body }),
    removeOwn: (id: string) => http<void>(`/api/clubs/me/attendance/own-matches/${id}`, { method: 'DELETE' }),
  },
  /**
   * Taquilla en directo de un partido: la de la cuenta del club (por el partido) o la del enlace de la puerta (sin cuenta,
   * por su código). Los toques y la huella van sin barra de carga: se mandan y se preguntan sin parar mientras se cobra.
   */
  boxOffice: {
    get: (target: BoxOfficeTarget, deviceId: string, silent = false) =>
      http<BoxOfficeDto>(`${boxOfficePath(target)}${qs({ deviceId })}`, { anonymous: target.kind === 'door', silent }),
    stamp: (target: BoxOfficeTarget) =>
      http<BoxOfficeStampDto>(`${boxOfficePath(target)}/stamp`, { anonymous: target.kind === 'door', silent: true }),
    /** Iniciar la recaudación; la cuenta del club puede traer los tipos y precios con los que se abre. */
    open: (target: BoxOfficeTarget, deviceId: string, tickets: TicketTypeInput[] | null = null) =>
      target.kind === 'club'
        ? http<BoxOfficeDto>(`${boxOfficePath(target)}/open`, { method: 'POST', body: { tickets, deviceId } })
        : http<BoxOfficeDto>(`${boxOfficePath(target)}/open${qs({ deviceId })}`, { method: 'POST', anonymous: true }),
    entries: (target: BoxOfficeTarget, deviceId: string, operations: BoxOfficeOperationInput[]) =>
      http<BoxOfficeEntriesResultDto>(`${boxOfficePath(target)}/entries`, {
        method: 'POST',
        body: { deviceId, operations },
        anonymous: target.kind === 'door',
        silent: true,
        keepCache: true,
      }),
    close: (target: BoxOfficeTarget, deviceId: string) =>
      http<BoxOfficeDto>(`${boxOfficePath(target)}/close${qs({ deviceId })}`, { method: 'POST', anonymous: target.kind === 'door' }),
    /** Solo la cuenta del club: tipos de entrada y precios antes de abrirla o con ella abierta. */
    setTickets: (matchId: string, tickets: TicketTypeInput[]) =>
      http<BoxOfficeDto>(`${boxOfficePath({ kind: 'club', matchId })}/tickets`, { method: 'PUT', body: { tickets } }),
    createDoorLink: (matchId: string) => http<BoxOfficeDto>(`${boxOfficePath({ kind: 'club', matchId })}/door-link`, { method: 'POST' }),
    removeDoorLink: (matchId: string) => http<BoxOfficeDto>(`${boxOfficePath({ kind: 'club', matchId })}/door-link`, { method: 'DELETE' }),
  },
  stats: {
    // Previsor de resultados: público, va sin token.
    prediction: (competitionId: string, matchday?: number | null) =>
      http<LeaguePredictionDto>(`/api/league/predictions?competitionId=${competitionId}${matchday ? `&matchday=${matchday}` : ''}`, { anonymous: true }),
    predictionEvolution: (competitionId: string) =>
      http<LeaguePredictionEvolutionDto>(`/api/league/predictions/evolution?competitionId=${competitionId}`, { anonymous: true, silent: true }),
    leagueTable: (competitionId?: string | null) =>
      http<LeagueTableDto>(competitionId ? `/api/league/table?competitionId=${encodeURIComponent(competitionId)}` : '/api/league/table'),
  },
};
