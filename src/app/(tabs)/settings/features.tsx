import { router } from 'expo-router';

import { Note } from '@/components/care-form';
import { FlowRow, FlowScreen } from '@/components/flow-screen';
import { LoadState } from '@/components/load-state';
import { DEVICE_LABEL } from '@/components/subject-card';
import { useHome, useSupportedMetrics } from '@/lib/care';

/** 01-D 지원 기능 (Figma 967:3135): 기기 종류별 기능과 연결된 기기가 재는 지표 */
export default function FeaturesScreen() {
  const home = useHome().data;
  const resource = useSupportedMetrics();
  const metrics = resource.data;

  return (
    <FlowScreen
      title="지원 기능"
      subtitle="기기에서 제공하는 기능을 확인해요"
      back="/settings/devices"
      action={{ label: '기기로 돌아가기', onPress: () => router.dismissTo('/settings/devices') }}
    >
      {home?.device ? (
        metrics ? (
          <FlowRow
            title={`연결된 기기 · ${DEVICE_LABEL[home.device]}`}
            meta={
              metrics
                .filter((metric) => metric.supported)
                .map((metric) => metric.name)
                .join(' · ') || '지원 지표를 확인하고 있어요'
            }
          />
        ) : (
          <LoadState resource={resource} />
        )
      ) : null}
      <FlowRow title="레이더형" meta="심박 · 호흡 · 재실 · 움직임 / 구성안" />
      <FlowRow title="카메라형" meta="심박 · 호흡 · 추가 지표 / 지원 시" />
      <FlowRow title="사진 · 이벤트 영상" meta="카메라형 + 동의 + 보호자 권한" />
      <FlowRow title="60초 기록" meta="지원 모델 + 연결 정상 + 측정 가능" />
      <Note
        title="미지원 기능은 숨겨요"
        body="저장된 링크로 들어온 경우에만 미지원 안내를 보여줘요."
      />
    </FlowScreen>
  );
}
