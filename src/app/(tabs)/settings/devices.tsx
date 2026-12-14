import { router } from 'expo-router';

import { FlowRow, FlowScreen } from '@/components/flow-screen';
import { LoadState } from '@/components/load-state';
import { Text } from '@/components/ui/text';
import { CONNECTION_LABEL, connectDevice, deviceName } from '@/components/settings-shared';
import { useDevices, useHome, useProfile } from '@/lib/care';

/** 기기 관리 (Figma 989:3857) */
export default function DevicesScreen() {
  const resource = useDevices();
  const subject = useHome().data?.subjectLabel;
  const devices = resource.data;
  const place = useProfile().data?.place;

  return (
    <FlowScreen title="기기 관리" subtitle="등록된 기기" back="/settings">
      {!devices ? (
        <LoadState resource={resource} />
      ) : devices.length ? (
        devices.map((device) => (
          <FlowRow
            key={device.id}
            title={deviceName(device)}
            meta={[subject, CONNECTION_LABEL[device.connection]].filter(Boolean).join(' · ')}
            onPress={() =>
              router.navigate({ pathname: '/settings/device', params: { id: device.id } })
            }
          />
        ))
      ) : (
        <>
          <Text className="py-6 text-muted">
            {subject ? `${subject}에게 연결된 기기가 없어요.` : '연결된 기기가 없어요.'}
          </Text>
          <FlowRow
            title="기기 연결하기"
            meta="이 대상에 기기를 다시 연결해요"
            onPress={() => connectDevice(place)}
          />
        </>
      )}
      <FlowRow title="지원 기능" meta="기기 종류별로 제공하는 기능" href="/settings/features" />
    </FlowScreen>
  );
}
