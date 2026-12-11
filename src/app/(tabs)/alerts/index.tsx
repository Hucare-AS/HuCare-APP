import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ackMessage } from '@/components/alert-text';
import { LoadState } from '@/components/load-state';
import { TabScreen } from '@/components/tab-screen';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { Text } from '@/components/ui/text';
import {
  acknowledgeFeedEvent,
  formatDate,
  formatElapsed,
  formatTime,
  isSameDay,
  now,
  useFeed,
  type FeedEvent,
} from '@/lib/care';
import { cn } from '@/lib/cn';

type StatusFilter = 'open' | 'all' | 'acked';

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'open', label: '미확인' },
  { value: 'all', label: '전체' },
  { value: 'acked', label: '확인됨' },
];

const SEVERITY_LABEL: Record<FeedEvent['severity'], string> = {
  critical: '긴급',
  warning: '주의',
  info: '안내',
};

/** 오늘 14:10 · 22분 전 */
function whenText(at: Date) {
  const day = isSameDay(at, now()) ? '오늘' : formatDate(at);
  return `${day} ${formatTime(at)} · ${formatElapsed(at)}`;
}

/** 알림 카드: 긴급은 빨강, 주의는 베이지, 확인했거나 안내면 배경 없이 */
function FeedCard({ event }: { event: FeedEvent }) {
  const open = !event.ack;
  const tone = open && event.severity === 'critical' ? 'critical' : open ? 'warning' : 'plain';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={event.title}
      onPress={() => router.navigate({ pathname: '/alerts/event', params: { id: event.id } })}
      className={cn(
        'gap-1 rounded-lg p-4 active:opacity-70',
        tone === 'critical' && 'bg-[#FFF0F0]',
        tone === 'warning' && 'bg-sand',
        tone === 'plain' && 'px-0',
      )}
    >
      <Text
        className={cn(
          'font-semibold leading-[20px] tracking-normal',
          tone === 'critical' ? 'text-care-red' : 'text-black',
        )}
      >
        {[SEVERITY_LABEL[event.severity], event.subjectName, open ? '미확인' : '확인됨'].join(
          ' · ',
        )}
      </Text>
      <Text
        className={cn(
          'text-[12px] leading-[17px] tracking-normal',
          tone === 'critical' ? 'text-care-red' : tone === 'plain' ? 'text-muted' : 'text-black',
        )}
      >
        {event.title}
        {'\n'}
        {whenText(event.at)}
      </Text>
      {event.ack ? (
        <Text className="text-[12px] leading-[17px] tracking-normal text-muted">
          {ackMessage(event.ack)}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** 07-A 알림 (Figma 967:2978): 모든 대상의 알림을 대상 · 확인 여부로 거른다 */
export default function AlertsScreen() {
  const resource = useFeed();
  const feed = resource.data;
  const [subject, setSubject] = useState('all');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [busy, setBusy] = useState(false);

  const subjects = [...new Map((feed ?? []).map((item) => [item.subjectId, item.subjectName]))];
  const subjectOptions = [
    { value: 'all', label: '전체 대상' },
    ...subjects.map(([value, label]) => ({ value, label })),
  ];
  const shown = (feed ?? []).filter(
    (item) =>
      (subject === 'all' || item.subjectId === subject) &&
      (status === 'all' || (status === 'open' ? !item.ack : !!item.ack)),
  );
  const openItems = shown.filter((item) => !item.ack);
  const openCount = (feed ?? []).filter((item) => !item.ack).length;

  const ackAll = async () => {
    setBusy(true);
    try {
      for (const item of openItems) await acknowledgeFeedEvent(item.id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <TabScreen title="알림" subtitle={feed ? `전체 대상 · 미확인 ${openCount}` : undefined}>
      <View className="mt-4 gap-3 px-6">
        {subjects.length > 1 ? (
          <Segmented label="대상" options={subjectOptions} value={subject} onChange={setSubject} />
        ) : null}
        <Segmented label="확인 여부" options={STATUS_OPTIONS} value={status} onChange={setStatus} />

        {!feed ? (
          <LoadState resource={resource} />
        ) : shown.length ? (
          shown.map((event) => <FeedCard key={event.id} event={event} />)
        ) : (
          <Text variant="note" className="py-6 text-center">
            {status === 'open' ? '확인할 알림이 없어요.' : '아직 받은 알림이 없어요.'}
          </Text>
        )}

        {openItems.length ? (
          <Button
            label={busy ? '확인하는 중…' : '미확인 알림 모두 확인'}
            variant="outline"
            disabled={busy}
            onPress={ackAll}
            className="mt-2"
          />
        ) : null}
      </View>
    </TabScreen>
  );
}
