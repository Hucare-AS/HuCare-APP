import { router } from 'expo-router';
import { useState } from 'react';

import { errorText, FlowMessage, FlowRow, FlowScreen, goBack } from '@/components/flow-screen';
import { endCare, useHome, useProfile } from '@/lib/care';

/**
 * 돌봄 종료 (대상 삭제). 시안이 없어 데이터 삭제 요청(989:5235) 흐름을 따른다.
 * 백엔드에 대상 즉시 삭제 API 가 없어 돌봄 종료(end_care) 파기 요청을 보낸다.
 */
export default function EndCareScreen() {
  const subject = useHome().data?.subjectLabel ?? '돌봄 대상';
  const canManage = useProfile().data?.canManage ?? false;
  const [ended, setEnded] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (ended) {
    return (
      <FlowScreen
        title="돌봄 종료를 요청했어요"
        subtitle={`${ended} · 접수됨`}
        back="/settings"
        action={{ label: '홈으로', onPress: () => router.navigate('/home') }}
      >
        <FlowRow title="사진과 수집" meta="저장된 사진은 지웠고 새 기록은 받지 않아요." />
        <FlowRow
          title="기록 파기"
          meta="파기가 끝나면 대상 목록에서 빠지고 함께 보던 보호자도 볼 수 없어요."
        />
        <FlowRow title="처리 문의" meta="고객지원으로 문의하기" href="/settings/contact" />
      </FlowScreen>
    );
  }

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await endCare();
      setEnded(subject);
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setBusy(false);
    }
  };

  return (
    <FlowScreen
      title={`${subject} 돌봄을 종료할까요?`}
      subtitle="주 보호자만 종료할 수 있어요. 되돌릴 수 없어요."
      back="/settings/privacy"
      action={{
        label: busy ? '보내는 중…' : '돌봄 종료하기',
        onPress: send,
        disabled: busy || !canManage,
      }}
    >
      <FlowRow title="사진은 바로 지워져요" meta="새 기록 수집도 멈춰요." />
      <FlowRow title="기록이 모두 파기돼요" meta="측정 · 알림 · 연락처 · 초대 코드" />
      <FlowRow title="기기 연결도 끝나요" meta="기기는 다른 대상에 다시 연결할 수 있어요." />
      <FlowRow
        title="취소"
        meta="개인정보와 동의로 돌아가기"
        onPress={() => goBack('/settings/privacy')}
      />
      <FlowMessage text={canManage ? error : '주 보호자에게 돌봄 종료를 요청해 주세요.'} />
    </FlowScreen>
  );
}
