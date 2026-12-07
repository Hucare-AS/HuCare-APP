import { Redirect, router } from 'expo-router';
import Head from 'expo-router/head';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';

import { LoadState } from '@/components/load-state';
import { formatClock, SubjectCard, subjectMeta } from '@/components/subject-card';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useScreenInsets } from '@/hooks/use-screen-insets';
import { useAuth } from '@/lib/auth';
import { selectSubject, useBoard, type SubjectSummary } from '@/lib/care';
import { cn } from '@/lib/cn';
import { updatePreferences, usePreferences } from '@/lib/preferences';

/** 전시 화면 갱신 주기 */
const REFRESH_MS = 15_000;
const MAX_WIDTH = 1440;
const SIDE_PADDING = 24;
const GAP = 18;

/** 화면 폭에 맞춘 열 수: 모바일 1 · 태블릿 2 · 데스크톱/TV 3 */
function columnsFor(width: number) {
  if (width >= 1180) return 3;
  if (width >= 720) return 2;
  return 1;
}

/** 14:32:05 */
function clockWithSeconds(date: Date) {
  return `${formatClock(date)}:${String(date.getSeconds()).padStart(2, '0')}`;
}

/**
 * 전시 모드 (/exhibit). 계정의 모든 대상을 한 화면에 카드로 띄우고 15초마다 새로 읽는다.
 * 위 칩으로 보여줄 대상을 고르며, 고른 결과는 이 브라우저에 남는다.
 */
export default function ExhibitScreen() {
  const auth = useAuth();

  // 저장된 세션을 읽기 전(정적 렌더링 · 하이드레이션 중)에는 아무것도 그리지 않는다
  if (auth.status === 'unknown') return null;
  if (auth.status === 'signedOut') {
    return <Redirect href={{ pathname: '/login', params: { next: 'exhibit' } }} />;
  }
  return <ExhibitBoard />;
}

function ExhibitBoard() {
  const insets = useScreenInsets();
  const { width } = useWindowDimensions();
  const resource = useBoard(REFRESH_MS);
  const { exhibitHidden } = usePreferences();
  const subjects = resource.data?.subjects;
  const updatedAt = resource.data?.fetchedAt;

  const hidden = new Set(exhibitHidden);
  const shown = subjects?.filter((subject) => !hidden.has(subject.id)) ?? [];

  const columns = columnsFor(width);
  const contentWidth = Math.min(width, MAX_WIDTH) - SIDE_PADDING * 2;
  const cardWidth = (contentWidth - GAP * (columns - 1)) / columns;

  const toggle = (id: string) =>
    updatePreferences({
      exhibitHidden: hidden.has(id)
        ? exhibitHidden.filter((item) => item !== id)
        : [...exhibitHidden, id],
    });

  const open = (subject: SubjectSummary) => {
    selectSubject(subject.id);
    router.push('/home/board');
  };

  return (
    <View className="flex-1 bg-surface">
      <Head>
        <title>HuCare 전시 모드</title>
      </Head>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top,
          paddingBottom: insets.bottom + 24,
          paddingHorizontal: SIDE_PADDING,
        }}
      >
        <View className="w-full self-center" style={{ maxWidth: MAX_WIDTH - SIDE_PADDING * 2 }}>
          <View className="h-9 flex-row items-center justify-between">
            <Text className="text-[20px] font-bold leading-[26px] tracking-[-0.5px]">HuCare</Text>
            <Button
              label="앱 홈"
              variant="neutral"
              className="px-4"
              onPress={() => router.navigate('/home')}
            />
          </View>
          <Text variant="pageTitle" className="mt-2">
            전시 모드
          </Text>
          <Text className="mt-1 leading-[17px] text-muted">
            {subjects
              ? `대상 ${shown.length} / ${subjects.length} · ${REFRESH_MS / 1000}초마다 자동 갱신` +
                (updatedAt ? ` · 마지막 갱신 ${clockWithSeconds(updatedAt)}` : '')
              : `${REFRESH_MS / 1000}초마다 자동 갱신`}
          </Text>
          {/* 갱신이 실패해도 마지막 값은 그대로 두고, 다음 주기에 다시 시도한다 */}
          {subjects && resource.error ? (
            <Text className="mt-1 leading-[17px] text-care-red">
              최근 갱신에 실패했어요. 다음 갱신 때 다시 시도해요.
            </Text>
          ) : null}

          {!subjects ? (
            <LoadState resource={resource} className="mt-10" />
          ) : subjects.length === 0 ? (
            <View className="mt-10 items-center gap-4">
              <Text className="text-muted">아직 이 계정에 연결된 대상이 없어요.</Text>
              <Button
                label="대상 추가"
                className="px-6"
                onPress={() => router.push('/home/register')}
              />
            </View>
          ) : (
            <>
              <View
                accessibilityLabel="보여줄 대상"
                className="mt-4 flex-row flex-wrap items-center gap-2"
              >
                {subjects.map((subject) => {
                  const on = !hidden.has(subject.id);
                  return (
                    <Pressable
                      key={subject.id}
                      accessibilityRole="checkbox"
                      accessibilityLabel={`${subject.label} 보기`}
                      accessibilityState={{ checked: on }}
                      onPress={() => toggle(subject.id)}
                      className={cn(
                        'rounded-lg px-3 py-[5px] active:opacity-70',
                        on ? 'bg-primary' : 'bg-white',
                      )}
                    >
                      <Text className={cn('leading-[20px]', on ? 'text-white' : 'text-black')}>
                        {subject.label}
                      </Text>
                    </Pressable>
                  );
                })}
                {exhibitHidden.length > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => updatePreferences({ exhibitHidden: [] })}
                    className="px-2 py-[5px] active:opacity-60"
                  >
                    <Text className="leading-[20px] text-primary">전체 보기</Text>
                  </Pressable>
                ) : null}
              </View>

              {shown.length === 0 ? (
                <Text className="mt-10 text-center text-muted">
                  위에서 보여줄 대상을 골라 주세요.
                </Text>
              ) : (
                <View className="mt-5 flex-row flex-wrap" style={{ gap: GAP }}>
                  {shown.map((subject) => (
                    <View key={subject.id} style={{ width: cardWidth }}>
                      <SubjectCard
                        subject={subject}
                        meta={subjectMeta(subject, ['place', 'device'])}
                        onPress={() => open(subject)}
                      />
                    </View>
                  ))}
                </View>
              )}
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
