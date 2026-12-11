import { Platform } from 'react-native';

/**
 * Google 로그인 (웹 전용, OpenID Connect implicit 리다이렉트).
 * 디자인의 커스텀 버튼을 그대로 쓰려고 GIS 버튼 대신 Google 인증 화면으로 이동했다가
 * /oauth/google 로 돌아와 URL 조각(#id_token=...)에서 ID 토큰을 꺼낸다.
 *
 * Google Cloud Console 의 이 클라이언트 ID 에 "승인된 리디렉션 URI" 로
 * `<웹 출처>/oauth/google` (예: http://localhost:8081/oauth/google, 배포 도메인) 을 등록해야 한다.
 * 네이티브는 별도 iOS/Android 클라이언트 ID 가 필요해 아직 지원하지 않는다.
 */
export const GOOGLE_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ?? '';

export const isGoogleLoginAvailable =
  Platform.OS === 'web' && typeof window !== 'undefined' && GOOGLE_CLIENT_ID !== '';

const PENDING_KEY = 'hucare.google.v1';
const CALLBACK_PATH = '/oauth/google';

type Pending = { state: string; nonce: string; remember: boolean };

export type GoogleRedirect = {
  idToken: string;
  /** 백엔드에는 원본 nonce 를, Google 에는 그 SHA-256 을 보낸다 */
  nonce: string;
  remember: boolean;
  /** ID 토큰의 이름 (가입 화면 기본값) */
  name: string;
};

function randomString(bytes = 32) {
  const values = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(values, (value) => value.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, '0')).join(
    '',
  );
}

/** Google 인증 화면으로 이동한다. remember: 로그인 유지하기 */
export async function startGoogleLogin(remember: boolean) {
  const pending: Pending = { state: randomString(), nonce: randomString(), remember };
  sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: `${window.location.origin}${CALLBACK_PATH}`,
    response_type: 'id_token',
    scope: 'openid email profile',
    state: pending.state,
    nonce: await sha256Hex(pending.nonce),
    prompt: 'select_account',
  });
  window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
}

function decodeName(idToken: string) {
  try {
    const payload = idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(payload), (char) => char.charCodeAt(0));
    const claims = JSON.parse(new TextDecoder().decode(bytes)) as { name?: string };
    return claims.name ?? '';
  } catch {
    return '';
  }
}

/** /oauth/google 에 돌아왔을 때 한 번 읽는다. 실패하면 화면에 보여줄 문장을 던진다 */
export function readGoogleRedirect(): GoogleRedirect {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  // 새로고침·뒤로가기로 토큰이 다시 쓰이지 않게 주소에서 지운다
  window.history.replaceState(null, '', window.location.pathname);

  let pending: Pending | null = null;
  try {
    pending = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? 'null') as Pending | null;
  } finally {
    sessionStorage.removeItem(PENDING_KEY);
  }

  const error = params.get('error');
  if (error === 'access_denied') throw new Error('Google 로그인을 취소했어요.');
  if (error) throw new Error('Google 로그인에 실패했어요. 다시 시도해 주세요.');

  const idToken = params.get('id_token');
  if (!idToken || !pending || params.get('state') !== pending.state) {
    throw new Error('Google 로그인 요청이 만료됐어요. 다시 시도해 주세요.');
  }
  return {
    idToken,
    nonce: pending.nonce,
    remember: pending.remember,
    name: decodeName(idToken),
  };
}
