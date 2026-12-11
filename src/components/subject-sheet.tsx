import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/cn';

export type SubjectInfo = {
  phone: string;
  place: string;
  careCenterPhone: string;
};
export type SubjectField = keyof SubjectInfo;

/** 단일 값 항목: 라벨 · 입력 placeholder · 버튼 문구 · 비워서 저장하면 지울 수 있는지 */
const TEXT_FIELDS = {
  phone: {
    label: '전화번호',
    placeholder: '전화번호를 입력해주세요',
    edit: '전화번호 수정',
    save: '전화번호 저장',
    clearable: true,
  },
  place: {
    label: '기기 설치 장소',
    placeholder: '기기가 설치된 장소를 입력해주세요',
    edit: '설치 장소 수정',
    save: '설치 장소 저장',
    clearable: false,
  },
  careCenterPhone: {
    label: '돌봄센터 연락처',
    placeholder: '돌봄센터 연락처를 입력해주세요',
    edit: '연락처 수정',
    save: '연락처 저장',
    clearable: true,
  },
} as const;

type TextField = keyof typeof TEXT_FIELDS;

const PLACEHOLDER = '#767676';

type SubjectSheetProps = {
  title: string;
  field: SubjectField | null;
  info: SubjectInfo;
  /** null 이면 그 항목을 지운다. 실패하면 오류 문장으로 거부한다 */
  onSave: (field: TextField, value: string | null) => Promise<void>;
  onClose: () => void;
};

function errorText(error: unknown) {
  return error instanceof Error && error.message ? error.message : '잠시 후 다시 시도해 주세요.';
}

/** 대상자 정보 수정 하단 팝업. 함께 보는 가족은 06-F 화면(/settings/family)으로 옮겼다 */
export function SubjectSheet({ title, field, info, onSave, onClose }: SubjectSheetProps) {
  return (
    <BottomSheet visible={!!field} onClose={onClose}>
      {field ? (
        <>
          <Text className="text-[24px] font-semibold leading-[34px] tracking-[-0.6px] text-black">
            {title}
          </Text>
          {/* key: 항목이 바뀌면 입력 상태 초기화 */}
          <TextBody
            key={field}
            {...TEXT_FIELDS[field]}
            value={info[field]}
            onSave={(value) => onSave(field, value)}
          />
        </>
      ) : null}
    </BottomSheet>
  );
}

type TextBodyProps = (typeof TEXT_FIELDS)[TextField] & {
  value: string;
  onSave: (value: string | null) => Promise<void>;
};

function TextBody({ label, placeholder, edit, save, clearable, value, onSave }: TextBodyProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!editing) return setEditing(true);
    const next = draft.trim();
    if (next === value) return setEditing(false);
    // 비워서 저장하면 지운다. 지울 수 없는 항목(설치 장소)은 빈 값을 저장하지 않는다
    if (!next && !clearable) return setEditing(false);
    setBusy(true);
    setError(null);
    try {
      await onSave(next || null);
      setEditing(false);
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Text className="mt-[9px] font-medium text-black">{label}</Text>
      <View className="mt-[5px]">
        {editing ? (
          <TextInput
            autoFocus
            accessibilityLabel={label}
            value={draft}
            onChangeText={setDraft}
            placeholder={placeholder}
            placeholderTextColor={PLACEHOLDER}
            className="border-b border-black py-0 font-sans text-[14px] font-light leading-[20px] text-black outline-none"
          />
        ) : (
          <Text className="font-light text-black">{value || '등록되지 않음'}</Text>
        )}
      </View>
      {editing && clearable && value ? (
        <Text variant="note" className="mt-2">
          비워서 저장하면 {label}를 지워요.
        </Text>
      ) : null}
      {error ? <Text className="mt-2 text-status-alert">{error}</Text> : null}
      <Button
        className={cn('mt-[35px]', busy && 'opacity-50')}
        label={busy ? '저장하는 중…' : editing ? save : edit}
        disabled={busy}
        onPress={submit}
      />
    </>
  );
}
