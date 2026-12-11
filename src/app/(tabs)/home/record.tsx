import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { FormMessage, Note } from '@/components/care-form';
import { errorText } from '@/components/flow-screen';
import { LoadState } from '@/components/load-state';
import { DEVICE_LABEL, formatClock } from '@/components/subject-card';
import { TabScreen } from '@/components/tab-screen';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import {
  startRecording,
  todayKey,
  useHome,
  useRecordings,
  useSupportedMetrics,
  type RecordingSession,
} from '@/lib/care';
import { cn } from '@/lib/cn';

const STATE_TEXT: Record<RecordingSession['state'], string> = {
  pending: '준비 중',
  recording: '기록 중',
  completed: '완료',
  failed: '실패',
};

/** 03-J 60초 기록 준비 (Figma 967:3166): 오늘 기록 상태와 기록 시작 */
export default function RecordScreen() {
  const home = useHome().data;
  const resource = useRecordings(todayKey());
  const sessions = resource.data;
  const metrics = useSupportedMetrics().data;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  const start = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await startRecording();
      setMessage({ text: '60초 기록을 마쳤어요.', error: false });
    } catch (reason) {
      setMessage({ text: errorText(reason), error: true });
    } finally {
      setBusy(false);
    }
  };

  const items =
    metrics
      ?.filter((metric) => metric.supported)
      .map((metric) => metric.name)
      .join(' · ') || '지원되는 심박 · 호흡 및 추가 지표';

  return (
    <TabScreen
      title="60초 기록 준비"
      subtitle={[home?.subjectLabel, home?.device ? DEVICE_LABEL[home.device] : null]
        .filter(Boolean)
        .join(' · ')}
    >
      <View className="mt-4 gap-[18px] px-6">
        <Note title="측정을 시작할 수 있어요" body="편안한 상태에서 기기 연결을 유지해주세요." />
        <View className="gap-[5px] py-[10px]">
          <Text className="text-[15px] font-semibold leading-[22px] tracking-normal">
            측정할 항목
          </Text>
          <Text className="text-[12px] leading-[17px] tracking-normal text-muted">{items}</Text>
        </View>

        <View className="gap-2">
          <Text className="text-[15px] font-semibold leading-[22px] tracking-normal">
            오늘 기록
          </Text>
          {!sessions ? (
            <LoadState resource={resource} />
          ) : sessions.length ? (
            sessions.map((session) => (
              <Text
                key={session.id}
                className={cn(
                  'text-[12px] leading-[17px] tracking-normal',
                  session.state === 'failed' ? 'text-care-red' : 'text-muted',
                )}
              >
                {formatClock(session.startedAt)} · {STATE_TEXT[session.state]}
                {session.state === 'recording' ? ` · ${session.elapsedSeconds}초` : ''}
                {session.failureReason ? ` · ${session.failureReason}` : ''}
              </Text>
            ))
          ) : (
            <Text className="text-[12px] leading-[17px] tracking-normal text-muted">
              아직 오늘 기록이 없어요.
            </Text>
          )}
        </View>

        <FormMessage text={message?.text ?? null} error={message?.error} />
        <Button
          label={busy ? '기록하는 중…' : '60초 기록 시작'}
          disabled={busy}
          onPress={start}
          className={cn(busy && 'opacity-50')}
        />
        <Button label="취소" variant="outline" onPress={() => router.dismissTo('/home/board')} />
      </View>
    </TabScreen>
  );
}
