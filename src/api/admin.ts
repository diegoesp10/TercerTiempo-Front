import { http } from '@/api/http';
import type { FederationContactDto } from '@/types/reschedules';
import type {
  AdminAuthResponse,
  AnalyticsReportDto,
  ClubScope,
  CommentCheckDto,
  CommentFilter,
  ForbiddenWordKind,
  ForbiddenWordsDto,
  RefereeCommentAdminDto,
  RefereeCommentsDto,
  AdminCookiePolicyDto,
  UpsertCookieRequest,
  AdminInjuryTypeDto,
  SaveInjuryTypeRequest,
  AdminBodySiteDto,
  SaveBodySiteRequest,
  AdminClubDto,
  VerificationEmailDto,
  EmailSetupDto,
  EmailTestDto,
  ClubInvitationDto,
  FootballSyncSettingsDto,
  InvitationClubDto,
  JobDto,
  JobErrorsReview,
  JobRunsReviewedDto,
  JobsOverviewDto,
  LicensesOverviewDto,
  LiveDownloadsDto,
  PresenceOverviewDto,
  PassHistoryDto,
  PassHistoryFilters,
  PassTransactionsDto,
  PaymentEventDto,
  PlatformPassEarningsDto,
  SimulatedLicenseEvent,
  LicensingSettingsDto,
  RunFootballSyncRequest,
  UpdateFootballSyncRequest,
  UpdateLicensingSettingsRequest,
  AdminVideosDto,
  DeleteOrphanVideoFilesResultDto,
  VideoStorageCheckDto,
  VideoTicketDto,
} from '@/types/api';

function historyQuery(filters: PassHistoryFilters) {
  const query = new URLSearchParams();
  if (filters.clubId) query.set('clubId', filters.clubId);
  if (filters.from) query.set('from', filters.from);
  if (filters.to) query.set('to', filters.to);
  const text = query.toString();
  return text ? `?${text}` : '';
}

/** Administración (/jobs): cada llamada lleva el token del administrador, aparte de la sesión normal. */
export const adminApi = {
  login: (userName: string, password: string) =>
    http<AdminAuthResponse>('/api/admin/login', { method: 'POST', body: { userName, password } }),
  verifyMfa: (ticket: string, code: string) =>
    http<AdminAuthResponse>('/api/admin/login/mfa', { method: 'POST', body: { ticket, code } }),
  jobs: (token: string, provider: string | null, silent = false) =>
    http<JobsOverviewDto>(`/api/admin/jobs?requests=200${provider ? `&provider=${encodeURIComponent(provider)}` : ''}`, { token, silent }),
  run: (token: string, job: string) => http<JobDto>(`/api/admin/jobs/${encodeURIComponent(job)}/run`, { method: 'POST', token }),
  /** Errores de unas ejecuciones vistos o solucionados (null: otra vez pendientes). */
  reviewRuns: (token: string, runIds: string[], review: JobErrorsReview | null) =>
    http<JobRunsReviewedDto>('/api/admin/jobs/runs/review', { method: 'PUT', token, body: { runIds, review } }),
  deleteRun: (token: string, runId: string) => http<null>(`/api/admin/jobs/runs/${encodeURIComponent(runId)}`, { method: 'DELETE', token }),
  footballSync: (token: string) => http<FootballSyncSettingsDto>('/api/admin/football-sync', { token, silent: true }),
  updateFootballSync: (token: string, body: UpdateFootballSyncRequest) =>
    http<FootballSyncSettingsDto>('/api/admin/football-sync', { method: 'PUT', token, body }),
  runFootballSync: (token: string, body: RunFootballSyncRequest) =>
    http<JobDto>('/api/admin/football-sync/run', { method: 'POST', token, body }),
  liveDownloads: (token: string) => http<LiveDownloadsDto>('/api/admin/live-downloads', { token, silent: true }),
  presence: (token: string, q: string) =>
    http<PresenceOverviewDto>(`/api/admin/presence${q ? `?q=${encodeURIComponent(q)}` : ''}`, { token, silent: true }),
  cancelSheetDownloads: (token: string, onlyFinished: boolean) =>
    http<number>(`/api/admin/sheet-downloads/cancel?onlyFinished=${onlyFinished}`, { method: 'POST', token }),
  analytics: (token: string, from: string, to: string, clubId: string | null, scope: ClubScope) =>
    http<AnalyticsReportDto>(
      `/api/admin/analytics?from=${from}&to=${to}&scope=${scope}${clubId ? `&clubId=${clubId}` : ''}`,
      { token, silent: true },
    ),
  cookies: (token: string) => http<AdminCookiePolicyDto>('/api/admin/cookies', { token, silent: true }),
  createCookie: (token: string, body: UpsertCookieRequest) => http<AdminCookiePolicyDto>('/api/admin/cookies', { method: 'POST', token, body }),
  updateCookie: (token: string, id: string, body: UpsertCookieRequest) =>
    http<AdminCookiePolicyDto>(`/api/admin/cookies/${id}`, { method: 'PUT', token, body }),
  deleteCookie: (token: string, id: string) => http<AdminCookiePolicyDto>(`/api/admin/cookies/${id}`, { method: 'DELETE', token }),
  injuryTypes: (token: string) => http<AdminInjuryTypeDto[]>('/api/admin/injury-types', { token, silent: true }),
  createInjuryType: (token: string, body: SaveInjuryTypeRequest) =>
    http<AdminInjuryTypeDto[]>('/api/admin/injury-types', { method: 'POST', token, body }),
  updateInjuryType: (token: string, code: string, body: SaveInjuryTypeRequest) =>
    http<AdminInjuryTypeDto[]>(`/api/admin/injury-types/${encodeURIComponent(code)}`, { method: 'PUT', token, body }),
  deleteInjuryType: (token: string, code: string) =>
    http<AdminInjuryTypeDto[]>(`/api/admin/injury-types/${encodeURIComponent(code)}`, { method: 'DELETE', token }),
  bodySites: (token: string) => http<AdminBodySiteDto[]>('/api/admin/body-sites', { token, silent: true }),
  createBodySite: (token: string, body: SaveBodySiteRequest) =>
    http<AdminBodySiteDto[]>('/api/admin/body-sites', { method: 'POST', token, body }),
  updateBodySite: (token: string, code: string, body: SaveBodySiteRequest) =>
    http<AdminBodySiteDto[]>(`/api/admin/body-sites/${encodeURIComponent(code)}`, { method: 'PUT', token, body }),
  deleteBodySite: (token: string, code: string) =>
    http<AdminBodySiteDto[]>(`/api/admin/body-sites/${encodeURIComponent(code)}`, { method: 'DELETE', token }),
  /** Todos los vídeos de la web y dónde se guardan (servicio de vídeo). */
  videos: (token: string) => http<AdminVideosDto>('/media/admin/videos', { token }),
  /** Cruza el almacén (la carpeta del entorno en R2) con los vídeos: sobrantes y archivos que faltan. */
  checkVideoStorage: (token: string) => http<VideoStorageCheckDto>('/media/admin/videos/storage', { token }),
  deleteOrphanVideoFiles: (token: string, keys: string[]) =>
    http<DeleteOrphanVideoFilesResultDto>('/media/admin/videos/storage/orphans/delete', { method: 'POST', token, body: { keys } }),
  /** Ticket de reproducción con el token del administrador: lo ve sin pase y no cuenta como visualización. */
  videoTicket: (token: string, videoId: string) => http<VideoTicketDto>(`/media/admin/videos/${videoId}/ticket`, { method: 'POST', token }),
  publishCookiePolicy: (token: string, version: string) =>
    http<AdminCookiePolicyDto>('/api/admin/cookies/policy', { method: 'POST', token, body: { version } }),
  licenses: (token: string) => http<LicensesOverviewDto>('/api/admin/licenses', { token }),
  /** Pases vendidos en toda la plataforma: total, parte de los clubes y parte de la plataforma, por club. */
  passEarnings: (token: string) => http<PlatformPassEarningsDto>('/api/admin/pass-earnings', { token }),
  /** Histórico de pases: todos los generados, cómo se hicieron y cómo se pagaron. */
  passHistory: (token: string, filters: PassHistoryFilters) =>
    http<PassHistoryDto>(`/api/admin/pass-history${historyQuery(filters)}`, { token }),
  /** Histórico interno de transacciones: ventas, cobros de los clubes y cobros devueltos, con el saldo tras cada línea. */
  passTransactions: (token: string, filters: PassHistoryFilters) =>
    http<PassTransactionsDto>(`/api/admin/pass-transactions${historyQuery(filters)}`, { token }),
  paymentEvents: (token: string, licenseId: string | null = null) =>
    http<PaymentEventDto[]>(`/api/admin/payment-events?max=100${licenseId ? `&licenseId=${licenseId}` : ''}`, { token, silent: true }),
  retryPaymentEvent: (token: string, id: string) => http<boolean>(`/api/admin/payment-events/${id}/retry`, { method: 'POST', token }),
  simulateLicenseEvent: (token: string, licenseId: string, event: SimulatedLicenseEvent) =>
    http<{ summary: string }>(`/api/admin/licenses/${licenseId}/simulate`, { method: 'POST', token, body: { event } }),
  licensingSettings: (token: string) => http<LicensingSettingsDto>('/api/admin/licensing-settings', { token }),
  updateLicensingSettings: (token: string, body: UpdateLicensingSettingsRequest) =>
    http<LicensingSettingsDto>('/api/admin/licensing-settings', { method: 'PUT', token, body }),
  invitations: (token: string) => http<ClubInvitationDto[]>('/api/admin/club-invitations', { token, silent: true }),
  invitationClubs: (token: string, q: string) =>
    http<InvitationClubDto[]>(`/api/admin/club-invitations/clubs?q=${encodeURIComponent(q)}`, { token, silent: true }),
  createInvitation: (token: string, note: string | null, expiresInDays: number | null, teamId: string) =>
    http<ClubInvitationDto>('/api/admin/club-invitations', { method: 'POST', token, body: { note, expiresInDays, teamId } }),
  revokeInvitation: (token: string, id: string) => http<ClubInvitationDto>(`/api/admin/club-invitations/${id}/revoke`, { method: 'POST', token }),
  clubs: (token: string) => http<AdminClubDto[]>('/api/admin/clubs', { token, silent: true }),
  /** Vuelve a mandar a un club sin verificar el correo para que lo acepte (el administrador no verifica a mano). */
  sendClubVerificationEmail: (token: string, id: string) =>
    http<VerificationEmailDto>(`/api/admin/clubs/${id}/verification-email`, { method: 'POST', token, silent: true }),
  refereeComments: (token: string, filter: CommentFilter, search: string) =>
    http<RefereeCommentsDto>(`/api/admin/moderation/referee-comments?filter=${filter}${search ? `&search=${encodeURIComponent(search)}` : ''}`, { token }),
  setCommentHidden: (token: string, ratingId: string, hidden: boolean) =>
    http<RefereeCommentAdminDto>(`/api/admin/moderation/referee-comments/${ratingId}/hidden`, { method: 'PUT', token, body: { hidden } }),
  forbiddenWords: (token: string) => http<ForbiddenWordsDto>('/api/admin/moderation/forbidden-words', { token }),
  addForbiddenWord: (token: string, term: string, kind: ForbiddenWordKind) =>
    http<ForbiddenWordsDto>('/api/admin/moderation/forbidden-words', { method: 'POST', token, body: { term, kind } }),
  removeForbiddenWord: (token: string, term: string) =>
    http<ForbiddenWordsDto>(`/api/admin/moderation/forbidden-words/${encodeURIComponent(term)}`, { method: 'DELETE', token }),
  checkText: (token: string, text: string) => http<CommentCheckDto>('/api/admin/moderation/check', { method: 'POST', token, body: { text } }),
  /** Correo de la federación de cada ámbito, adonde la app manda los cambios de horario acordados de sus ligas. */
  federationContacts: (token: string) => http<FederationContactDto[]>('/api/admin/federation-contacts', { token }),
  /** Sin correo (vacío) se quita: los clubes de ese ámbito imprimen el acuerdo y lo presentan ellos. Devuelve la lista entera. */
  setFederationContact: (token: string, territoryId: string, email: string | null, name: string | null) =>
    http<FederationContactDto[]>(`/api/admin/federation-contacts/${territoryId}`, { method: 'PUT', token, body: { email, name } }),
  emailSetup: (token: string) => http<EmailSetupDto>('/api/admin/email', { token }),
  /** Manda en el momento un ejemplo de cada correo de la app a esa dirección y dice qué ha pasado con cada uno. */
  sendTestEmails: (token: string, to: string) => http<EmailTestDto>('/api/admin/email/test', { method: 'POST', token, body: { to } }),
};
