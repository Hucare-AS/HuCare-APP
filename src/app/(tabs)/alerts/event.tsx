import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { ackMessage } from '@/components/alert-text';
import { FormMessage, Note } from '@/components/care-form';
import { errorText } from '@/components/flow-screen';
import { LoadState } from '@/components/load-state';
import { DEVICE_LABEL } from '@/components/subject-card';
import { TabScreen } from '@/components/tab-screen';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { callPhone } from '@/lib/call';
import {
  acknowledgeFeedEvent,
  formatDate,
  formatTime,
  isSameDay,
  now,
  selectSubject,
  useFeed,
  useProfile,
  useSubjects,
} from '@/lib/care';

function InfoRow({ title, meta }: { title: string; meta: string }) {
  return (
    <View className="gap-[5px] py-[10px]">
      <Text className="text-[15px] font-semibold leading-[22px] tracking-normal">{title}</Text>
      <Text className="text-[12px] leading-[17px] tracking-normal text-muted">{meta}</Text>
    </View>
  );
}

/** 07-B 이벤트 상세 (Figma 967:3258). 열면 그 알림의 대상을 고른다 (전화 · 사진이 그 대상 기준) */
export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const resource = useFeed();
  const event = resource.data?.find((item) => item.id === id) ?? null;
  const target = useSubjects().data?.find((item) => item.id === event?.subjectId) ?? null;
  const phone = useProfile().data?.phone ?? null;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (event?.subjectId) selectSubject(event.subjectId);
  }, [event?.subjectId]);

  if (!event) {
    return (
      <TabScreen title="이벤트 상세">
        <View className="mt-4 px-6">
          {resource.data ? (
            <Text variant="note">알림을 찾을 수 없어요.</Text>
          ) : (
            <LoadState resource={resource} />
          )}
        </View>
      </TabScreen>
    );
  }

  const when = `${isSameDay(event.at, now()) ? '오늘' : formatDate(event.at)} ${formatTime(event.at)}`;
  const critical = event.severity === 'critical';
  const body = [
    ...event.lines,
    '알림만으로 실제 상황을 확정할 수 없어요. 대상의 상태를 확인해주세요.',
  ].join('\n');

  const ack = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await acknowledgeFeedEvent(event.id);
    } catch (reason) {
      setMessage(errorText(reason));
    } finally {
      setBusy(false);
    }
  };

  return (
    <TabScreen title="이벤트 상세" subtitle={`${event.subjectName} · ${when}`}>
      <View className="mt-4 gap-[18px] px-6">
        {critical ? (
          <View className="gap-2 rounded-lg bg-[#FFF0F0] p-4">
            <Text className="font-semibold leading-[20px] tracking-normal text-care-red">
              {event.title}
            </Text>
            <Text className="text-[12px] leading-[17px] tracking-normal text-care-red">{body}</Text>
          </View>
        ) : (
          <Note title={event.title} body={body} />
        )}
        <InfoRow
          title="발생 정보"
          meta={[
            target?.place,
            target?.device ? `${DEVICE_LABEL[target.device]}` : null,
            '이벤트 감지',
          ]
            .filter(Boolean)
            .join(' · ')}
        />
        <InfoRow
          title="확인 상태"
          meta={event.ack ? ackMessage(event.ack) : '아직 확인하지 않은 알림'}
        />
        <FormMessage text={message} error />
        <Button
          label="전화로 상태 확인"
          disabled={!phone}
          onPress={() => callPhone(phone)}
          className={phone ? undefined : 'opacity-50'}
        />
        {event.ack ? null : (
          <Button
            label={busy ? '확인하는 중…' : '확인했어요'}
            variant="outline"
            disabled={busy}
            onPress={ack}
          />
        )}
        {target?.device === 'camera' ? (
          <Button
            label="이벤트 영상 보기"
            variant="outline"
            onPress={() => router.navigate({ pathname: '/home/photos', params: { tab: 'videos' } })}
          />
        ) : null}
      </View>
    </TabScreen>
  );
}
