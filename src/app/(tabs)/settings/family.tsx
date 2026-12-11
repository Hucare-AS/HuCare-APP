import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Note } from '@/components/care-form';
import { errorText, FlowMessage, FlowRow, FlowScreen } from '@/components/flow-screen';
import { LoadState } from '@/components/load-state';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Toggle } from '@/components/ui/toggle';
import {
  removeMember,
  setMediaPermission,
  useProfile,
  type FamilyMember,
  type MediaPurpose,
} from '@/lib/care';

const ROLE: Record<FamilyMember['role'], { label: string; scope: string }> = {
  owner: { label: '주 보호자', scope: '기기 · 초대 · 권한 · 동의 관리' },
  caregiver: { label: '보호자', scope: '상태 · 기록 · 알림 조회 / 확인' },
  viewer: { label: '보기 전용', scope: '상태 조회' },
};

/** 06-F 함께 돌보는 보호자 (Figma 967:3195): 보호자 목록 · 내보내기 · 사진/영상 조회 허용 */
export default function FamilyScreen() {
  const resource = useProfile();
  const profile = resource.data;
  const [picked, setPicked] = useState<FamilyMember | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!profile) {
    return (
      <FlowScreen title="함께 돌보는 보호자" back="/settings">
        <LoadState resource={resource} />
      </FlowScreen>
    );
  }

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setBusy(false);
    }
  };

  const remove = (member: FamilyMember) =>
    run(async () => {
      await removeMember(member.id, member.me);
      setPicked(null);
      if (member.me) router.dismissTo('/home');
    });

  const toggle = (member: FamilyMember, purpose: MediaPurpose, allowed: boolean) =>
    run(() => setMediaPermission(member.id, purpose, allowed));

  const caregivers = profile.family.filter((member) => member.role === 'caregiver');

  return (
    <FlowScreen
      title="함께 돌보는 보호자"
      subtitle={`${profile.subjectLabel} · ${profile.canManage ? '주 보호자 관리 화면' : '보호자'}`}
      back="/settings"
    >
      {profile.family.map((member) => {
        const selectable = member.me || (profile.canManage && member.role !== 'owner');
        return (
          <FlowRow
            key={member.id}
            title={`${member.name} · ${ROLE[member.role].label}`}
            meta={ROLE[member.role].scope}
            onPress={
              selectable ? () => setPicked(picked?.id === member.id ? null : member) : undefined
            }
          />
        );
      })}

      {picked ? (
        <View className="mb-2 gap-2 rounded-lg bg-sand p-4">
          <Text className="font-semibold">
            {picked.me
              ? '이 대상의 돌봄에서 나갈까요?'
              : `${picked.name}님을 함께 돌보는 보호자에서 내보낼까요?`}
          </Text>
          <Text className="text-[12px] leading-[17px]">
            {picked.me
              ? '나가면 이 대상의 기록과 알림을 더 볼 수 없어요.'
              : '다시 함께 보려면 새로 초대해야 해요.'}
          </Text>
          <Button
            label={picked.me ? '나가기' : '내보내기'}
            variant="outline"
            disabled={busy}
            onPress={() => remove(picked)}
            className="mt-1"
          />
        </View>
      ) : null}

      {profile.canManage ? (
        <>
          <Button
            label="보호자 초대"
            onPress={() => router.navigate('/settings/invite')}
            className="my-3"
          />
          {caregivers.map((member) =>
            (['photo', 'video'] as const).map((purpose) => (
              <FlowRow
                key={`${member.id}-${purpose}`}
                title={`${member.name} · ${purpose === 'photo' ? '사진' : '영상'} 조회`}
                meta={member.media ? null : '현재 허용 상태를 서버에서 알 수 없어요'}
                right={
                  <Toggle
                    label={`${member.name} ${purpose === 'photo' ? '사진' : '영상'} 조회`}
                    checked={member.media?.[purpose] ?? false}
                    onChange={(allowed) => toggle(member, purpose, allowed)}
                  />
                }
              />
            )),
          )}
          <Note
            title="영상 열람 조건"
            body="지원 기기 · 영상 저장 동의 · 문자 인증을 마친 보호자만 이벤트 영상을 볼 수 있어요."
          />
        </>
      ) : (
        <Pressable disabled className="py-3">
          <Text variant="note">보호자 초대와 사진 · 영상 권한은 주 보호자만 바꿀 수 있어요.</Text>
        </Pressable>
      )}
      <FlowMessage text={error} />
    </FlowScreen>
  );
}
