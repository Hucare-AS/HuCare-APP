import { formatTime, type CareEvent } from '@/lib/care';

/** 김영희님이 오후 06:18에 확인했어요. */
export const ackMessage = (ack: NonNullable<CareEvent['ack']>) =>
  `${ack.by}님이 ${formatTime(ack.at)}에 확인했어요.`;
