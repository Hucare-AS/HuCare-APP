import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';

import {
  AuthHeader,
  AuthSubmit,
  AuthSwitch,
  AuthTitle,
  describeAuthError,
  UnderlineField,
} from '@/components/auth-form';
import { Screen } from '@/components/screen';
import { Text } from '@/components/ui/text';
import { useScreenInsets } from '@/hooks/use-screen-insets';
import { completeGoogleSignup, loginWithGoogle } from '@/lib/auth';
import { readGoogleRedirect, type GoogleRedirect } from '@/lib/google-auth';

type Step =
  | { kind: 'loading' }
  | { kind: 'failed'; message: string }
  | { kind: 'signup'; signupToken: string; redirect: GoogleRedirect };

/**
 * Google 인증 후 돌아오는 화면 (src/lib/google-auth.ts).
 * 이미 가입한 계정이면 바로 홈으로, 처음이면 이름을 받아 가입을 마친다.
 */
export default function GoogleCallbackScreen() {
  const insets = useScreenInsets();
  const [step, setStep] = useState<Step>({ kind: 'loading' });
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    // 개발 모드의 이중 실행에서도 토큰을 한 번만 쓴다
    if (started.current || Platform.OS !== 'web') return;
    started.current = true;
    (async () => {
      let redirect: GoogleRedirect;
      try {
        redirect = readGoogleRedirect();
      } catch (reason) {
        setStep({ kind: 'failed', message: (reason as Error).message });
        return;
      }
      try {
        const result = await loginWithGoogle(redirect.idToken, redirect.nonce, redirect.remember);
        if (result.status === 'signedIn') {
          router.replace('/home');
          return;
        }
        setName(redirect.name);
        setStep({ kind: 'signup', signupToken: result.signupToken, redirect });
      } catch (reason) {
        setStep({ kind: 'failed', message: describeAuthError(reason) });
      }
    })();
  }, []);

  const backToLogin = () => router.replace('/login');

  if (step.kind === 'loading') {
    return (
      <Screen className="items-center justify-center bg-white">
        <ActivityIndicator color="#767676" />
        <Text className="mt-4 text-muted">Google 계정을 확인하고 있어요…</Text>
      </Screen>
    );
  }

  if (step.kind === 'failed') {
    return (
      <Screen className="bg-white">
        <AuthHeader fallback="/login" />
        <View className="flex-1 px-[26px]">
          <AuthTitle title="Google 로그인" subtitle="로그인하지 못했어요" />
          <Text accessibilityLiveRegion="polite" className="mt-10 text-center text-status-alert">
            {step.message}
          </Text>
          <View className="mt-10">
            <AuthSubmit label="로그인으로 돌아가기" onPress={backToLogin} />
          </View>
        </View>
      </Screen>
    );
  }

  const submit = async () => {
    if (busy) return;
    if (!name.trim()) {
      setError('이름을 입력해 주세요.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await completeGoogleSignup(step.signupToken, name, step.redirect);
      router.replace('/home');
    } catch (reason) {
      setError(describeAuthError(reason));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen className="bg-white">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <AuthHeader fallback="/login" />
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="grow px-[26px]"
          contentContainerStyle={{ paddingBottom: insets.bottom + 42 }}
        >
          <AuthTitle title="회원가입" subtitle="Google 계정으로 가입을 마쳐주세요" />
          <View className="mt-[60px]">
            <UnderlineField
              label="이름"
              strongLabel
              value={name}
              onChangeText={setName}
              placeholder="이름을 입력해주세요"
              autoComplete="name"
              onSubmitEditing={submit}
            />
          </View>
          {error ? (
            <Text accessibilityLiveRegion="polite" className="mt-6 text-center text-status-alert">
              {error}
            </Text>
          ) : null}
          <View className="mt-[60px]">
            <AuthSubmit label={busy ? '잠시만요…' : '가입 완료'} disabled={busy} onPress={submit} />
          </View>
          <View className="min-h-10 flex-1" />
          <AuthSwitch
            question="다른 방법으로 로그인할까요?"
            action="로그인"
            onPress={backToLogin}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
