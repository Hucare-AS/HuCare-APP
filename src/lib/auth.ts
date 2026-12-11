import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { ApiError, buildUrl, isApiMode, request, type RequestOptions } from '@/lib/api';

/**
 * 보호자 로그인 세션.
 * 웹: "로그인 유지하기"를 켜면 localStorage, 끄면 sessionStorage(브라우저를 닫으면 로그아웃)에 저장한다.
 * 네이티브: 아직 영속 저장소가 없어 메모리에만 둔다 (앱 재시작 시 다시 로그인).
 * 목업 모드에서는 항상 로그인된 시연 계정이다.
 */
export type AuthUser = { id: string; displayName: string };

type Session = {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
  /** 액세스 토큰 만료 시각 (epoch ms) */
  expiresAt: number;
};

/** unknown: 저장된 세션을 아직 읽지 않음 (정적 렌더링·하이드레이션 중) */
export type AuthState =
  { status: 'unknown' } | { status: 'signedOut' } | { status: 'signedIn'; user: AuthUser };

type SessionView = {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
};

const STORAGE_KEY = 'hucare.session.v1';
const DEMO_USER: AuthUser = { id: 'demo', displayName: '김영희' };
const UNKNOWN: AuthState = { status: 'unknown' };
const SIGNED_OUT: AuthState = { status: 'signedOut' };
/** 만료 직전 토큰으로 요청하지 않도록 30초 일찍 갱신한다 */
const EXPIRY_MARGIN_MS = 30_000;

type StorageKind = 'localStorage' | 'sessionStorage';

function webStorage(kind: StorageKind): Storage | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    return window[kind];
  } catch {
    return null;
  }
}

let session: Session | null = null;
/** 지금 세션을 둔 저장소 */
let storageKind: StorageKind = 'localStorage';
let state: AuthState | null = isApiMode ? null : { status: 'signedIn', user: DEMO_USER };
const listeners = new Set<() => void>();
const signOutListeners = new Set<() => void>();

function load(): AuthState {
  session = null;
  for (const kind of ['localStorage', 'sessionStorage'] as const) {
    try {
      const saved = webStorage(kind)?.getItem(STORAGE_KEY);
      if (saved) {
        session = JSON.parse(saved) as Session;
        storageKind = kind;
        break;
      }
    } catch {
      // 읽을 수 없는 저장소는 건너뛴다
    }
  }
  return session ? { status: 'signedIn', user: session.user } : SIGNED_OUT;
}

function setSession(next: Session | null) {
  const wasSignedIn = !!session;
  session = next;
  state = next ? { status: 'signedIn', user: next.user } : SIGNED_OUT;
  try {
    webStorage('localStorage')?.removeItem(STORAGE_KEY);
    webStorage('sessionStorage')?.removeItem(STORAGE_KEY);
    if (next) webStorage(storageKind)?.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 저장이 막혀 있으면 메모리 세션으로만 동작한다
  }
  if (wasSignedIn && !next) signOutListeners.forEach((listener) => listener());
  listeners.forEach((listener) => listener());
}

function fromView(view: SessionView): Session {
  return {
    user: view.user,
    accessToken: view.accessToken,
    refreshToken: view.refreshToken,
    expiresAt: Date.now() + view.expiresIn * 1000,
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getState() {
  return (state ??= load());
}

export function useAuth() {
  return useSyncExternalStore(subscribe, getState, () => (isApiMode ? UNKNOWN : getState()));
}

export function currentUser() {
  const current = getState();
  return current.status === 'signedIn' ? current.user : null;
}

/** 로그아웃되면(직접 또는 토큰 만료) 호출된다. 캐시 비우기용 */
export function onSignOut(listener: () => void) {
  signOutListeners.add(listener);
  return () => {
    signOutListeners.delete(listener);
  };
}

/** remember: 로그인 유지하기. 끄면 브라우저를 닫을 때 로그아웃된다 */
export async function login(email: string, password: string, remember = true) {
  const view = await request<SessionView>('/auth/login', {
    method: 'POST',
    body: { email: email.trim(), password },
  });
  storageKind = remember ? 'localStorage' : 'sessionStorage';
  setSession(fromView(view));
}

type GoogleLoginView =
  (SessionView & { signupRequired?: false }) | { signupRequired: true; signupToken: string };

export type GoogleLoginResult =
  { status: 'signedIn' } | { status: 'signupRequired'; signupToken: string };

/** Google ID 토큰으로 로그인한다. 처음 쓰는 계정이면 이름을 받아 completeGoogleSignup 으로 가입한다 */
export async function loginWithGoogle(
  idToken: string,
  nonce: string,
  remember = true,
): Promise<GoogleLoginResult> {
  const view = await request<GoogleLoginView>('/auth/login/google', {
    method: 'POST',
    body: { idToken, nonce },
  });
  if (view.signupRequired) return { status: 'signupRequired', signupToken: view.signupToken };
  storageKind = remember ? 'localStorage' : 'sessionStorage';
  setSession(fromView(view));
  return { status: 'signedIn' };
}

/** Google 계정으로 가입을 마친다. 가입 응답에 세션이 없어 같은 ID 토큰으로 다시 로그인한다 */
export async function completeGoogleSignup(
  signupToken: string,
  displayName: string,
  login: { idToken: string; nonce: string; remember: boolean },
) {
  await request('/auth/signup/complete', {
    method: 'POST',
    body: { signupToken, displayName: displayName.trim() },
  });
  const result = await loginWithGoogle(login.idToken, login.nonce, login.remember);
  if (result.status !== 'signedIn') {
    throw new ApiError(0, 'SIGNUP_INCOMPLETE', '가입을 마치지 못했어요. 다시 시도해 주세요.');
  }
}

/** 재설정 메일의 링크로 돌아왔을 때 쓸 요청 id. 같은 브라우저에서만 이어서 할 수 있다 */
const RECOVERY_KEY = 'hucare.recovery.v1';

/** 비밀번호 재설정 메일을 보낸다 */
export async function requestPasswordReset(email: string) {
  const result = await request<{ request_id: string }>('/auth/recovery-requests', {
    method: 'POST',
    body: { email: email.trim() },
  });
  try {
    webStorage('localStorage')?.setItem(RECOVERY_KEY, result.request_id);
  } catch {
    // 저장이 막혀 있으면 재설정 화면에서 다시 요청하라고 안내한다
  }
}

/**
 * 메일 링크의 token_hash 로 새 비밀번호를 정한다.
 * 백엔드는 Supabase 복구 메일을 쓰므로, 메일 링크가 /reset-password?token_hash=... 로 오도록 Supabase 템플릿 설정이 필요하다.
 */
export async function completePasswordReset(tokenHash: string, password: string) {
  let requestId: string | null = null;
  try {
    requestId = webStorage('localStorage')?.getItem(RECOVERY_KEY) ?? null;
  } catch {
    requestId = null;
  }
  if (!requestId) {
    throw new ApiError(
      0,
      'RECOVERY_UNAVAILABLE',
      '이 브라우저에서 비밀번호 찾기를 다시 요청해 주세요.',
    );
  }
  await request(`/auth/recovery-requests/${requestId}/complete`, {
    method: 'POST',
    body: { token_hash: tokenHash, password },
  });
  try {
    webStorage('localStorage')?.removeItem(RECOVERY_KEY);
  } catch {
    // 지우지 못해도 다음 요청 때 덮어쓴다
  }
}

/** 가입 후 이메일 인증이 필요하면 'CONFIRM_EMAIL', 바로 로그인했으면 'LOGGED_IN' */
export async function signup(email: string, password: string, displayName: string) {
  const result = await request<{ nextAction: string }>('/auth/signup', {
    method: 'POST',
    body: { email: email.trim(), password, displayName: displayName.trim() },
  });
  if (result.nextAction === 'CONFIRM_EMAIL') return 'CONFIRM_EMAIL' as const;
  await login(email, password);
  return 'LOGGED_IN' as const;
}

export async function logout() {
  const token = session?.accessToken;
  setSession(null);
  if (token) {
    await request('/auth/logout', { method: 'POST', token, body: {} }).catch(() => {});
  }
}

let refreshing: Promise<Session | null> | null = null;

/** 동시에 여러 요청이 401 을 받아도 갱신은 한 번만 한다 */
function refreshSession(stale: Session): Promise<Session | null> {
  // 다른 요청이 이미 갱신을 끝냈으면 그 세션을 쓴다
  if (session !== stale) return Promise.resolve(session);
  refreshing ??= request<SessionView>('/auth/refresh', {
    method: 'POST',
    body: { refreshToken: stale.refreshToken },
  })
    .then((view) => {
      // 갱신 중에 로그아웃했다면 세션을 되살리지 않는다
      if (session !== stale) return session;
      const next = fromView(view);
      setSession(next);
      return next;
    })
    .catch((error: unknown) => {
      if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
        if (session !== stale) return session;
        setSession(null);
        return null;
      }
      throw error;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

const signedOutError = () => new ApiError(401, 'UNAUTHENTICATED', '다시 로그인해 주세요.');

/** 만료 직전이면 갱신한 액세스 토큰 */
async function freshSession() {
  getState();
  let current = session;
  if (!current) throw signedOutError();
  if (current.expiresAt - EXPIRY_MARGIN_MS < Date.now()) {
    current = await refreshSession(current);
    if (!current) throw signedOutError();
  }
  return current;
}

/** 응답 본문을 직접 읽어야 하는 요청 (SSE). 실패하면 ApiError */
/** JSON 이 아닌 응답(사진 · 스트림)을 그대로 받는다. 401 이면 토큰을 갱신해 한 번 더 보낸다 */
export async function authedFetch(
  path: string,
  options: { query?: Record<string, string>; accept: string; signal?: AbortSignal },
): Promise<Response> {
  const send = (token: string) =>
    fetch(buildUrl(path, options.query), {
      headers: { Accept: options.accept, Authorization: `Bearer ${token}` },
      signal: options.signal,
    });
  const current = await freshSession();
  const response = await send(current.accessToken);
  if (response.status !== 401) return response;
  const renewed = await refreshSession(current);
  if (!renewed) throw signedOutError();
  return send(renewed.accessToken);
}

export async function authedStream(
  path: string,
  query: Record<string, string>,
  signal: AbortSignal,
): Promise<Response> {
  const response = await authedFetch(path, { query, accept: 'text/event-stream', signal });
  if (!response.ok || !response.body) {
    throw new ApiError(response.status, 'STREAM_ERROR', '실시간 연결이 끊겼어요.');
  }
  return response;
}

/** 액세스 토큰을 붙여 보내고, 만료됐으면 한 번 갱신한 뒤 다시 보낸다 */
export async function authedRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const current = await freshSession();
  try {
    return await request<T>(path, { ...options, token: current.accessToken });
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
    const renewed = await refreshSession(current);
    if (!renewed) throw signedOutError();
    return request<T>(path, { ...options, token: renewed.accessToken });
  }
}
