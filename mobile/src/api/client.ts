import type {
  AnswerResponse,
  ApiErrorBody,
  AskRequest,
  CatchupRequest,
  CatchupResponse,
  ExplainRequest,
  LiveState,
  MatchInfo,
  MatchStatus,
  MatchSummary,
  PlayersResponse,
  TimelineResponse,
} from './types';

const DEFAULT_BASE_URL = 'http://localhost:8000/v1';
const TIMEOUT_MS = 15_000; // generous: a sleeping free-tier server can take a while to wake up

export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL ?? DEFAULT_BASE_URL).replace(/\/+$/, '');

/** Every failure becomes an ApiError; `code` is the backend's error code, or network / timeout. */
export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function isErrorBody(value: unknown): value is ApiErrorBody {
  return typeof value === 'object' && value !== null && 'error' in value;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...init?.headers },
      signal: controller.signal,
    });
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError';
    throw new ApiError(
      aborted ? 'timeout' : 'network',
      aborted ? 'The server took too long.' : 'No connection.',
    );
  } finally {
    clearTimeout(timer);
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    if (isErrorBody(body)) throw new ApiError(body.error.code, body.error.message, response.status);
    throw new ApiError(`http_${response.status}`, 'Something went wrong.', response.status);
  }
  return body as T;
}

export const api = {
  matches: (status?: MatchStatus) =>
    request<MatchSummary[]>(status ? `/matches?status=${status}` : '/matches'),
  match: (id: string) => request<MatchInfo>(`/matches/${encodeURIComponent(id)}`),
  state: (id: string, ballIndex?: number) =>
    request<LiveState>(
      `/matches/${encodeURIComponent(id)}/state${ballIndex === undefined ? '' : `?ball_index=${ballIndex}`}`,
    ),
  timeline: (id: string) => request<TimelineResponse>(`/matches/${encodeURIComponent(id)}/timeline`),
  players: (id: string, ballIndex?: number) =>
    request<PlayersResponse>(
      `/matches/${encodeURIComponent(id)}/players${ballIndex === undefined ? '' : `?ball_index=${ballIndex}`}`,
    ),
  catchup: (body: CatchupRequest) =>
    request<CatchupResponse>('/ai/catchup', { method: 'POST', body: JSON.stringify(body) }),
  explain: (body: ExplainRequest) =>
    request<AnswerResponse>('/ai/explain', { method: 'POST', body: JSON.stringify(body) }),
  ask: (body: AskRequest) =>
    request<AnswerResponse>('/ai/ask', { method: 'POST', body: JSON.stringify(body) }),
  health: () => request<{ status: string; version: string }>('/health'),
};
