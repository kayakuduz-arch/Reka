import type { ChatMessageItem } from '../types/messaging';
import { generateClientId, sendChatMessage } from './messagingService';

export interface ScheduledMessageItem {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  replyToMessageId?: string | null;
  effectId?: string | null;
  scheduledFor: number;
  createdAt: number;
}

const STORAGE_KEY = 'reka_scheduled_messages_v1';
export const SCHEDULED_CHANGED_EVENT = 'reka:scheduled-messages-changed';
export const SCHEDULED_SENT_EVENT = 'reka:scheduled-message-sent';

const inflightIds = new Set<string>();

function readAllRaw(): ScheduledMessageItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is ScheduledMessageItem =>
        Boolean(x && typeof x.id === 'string' && typeof x.conversationId === 'string' && typeof x.body === 'string' && typeof x.scheduledFor === 'number')
    );
  } catch {
    return [];
  }
}

function writeAllRaw(items: ScheduledMessageItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore quota errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SCHEDULED_CHANGED_EVENT));
  }
}

export function listScheduledMessages(
  senderId?: string,
  conversationId?: string
): ScheduledMessageItem[] {
  return readAllRaw()
    .filter((item) => {
      if (senderId && item.senderId !== senderId) return false;
      if (conversationId && item.conversationId !== conversationId) return false;
      return true;
    })
    .sort((a, b) => a.scheduledFor - b.scheduledFor);
}

export function addScheduledMessage(params: {
  conversationId: string;
  senderId: string;
  body: string;
  replyToMessageId?: string | null;
  effectId?: string | null;
  scheduledFor: number;
}): ScheduledMessageItem {
  const item: ScheduledMessageItem = {
    id: generateClientId('sched'),
    conversationId: params.conversationId,
    senderId: params.senderId,
    body: params.body.trim(),
    replyToMessageId: params.replyToMessageId || null,
    effectId: params.effectId || null,
    scheduledFor: params.scheduledFor,
    createdAt: Date.now(),
  };
  const next = [...readAllRaw(), item];
  writeAllRaw(next);
  return item;
}

export function removeScheduledMessage(id: string): void {
  const next = readAllRaw().filter((item) => item.id !== id);
  writeAllRaw(next);
}

export async function sendScheduledMessageNow(
  item: ScheduledMessageItem
): Promise<ChatMessageItem | null> {
  if (inflightIds.has(item.id)) return null;
  inflightIds.add(item.id);
  try {
    const metadata: Record<string, unknown> = {
      scheduled_sent: true,
    };
    if (item.effectId) {
      metadata.message_effect = item.effectId;
    }
    const sent = await sendChatMessage({
      conversationId: item.conversationId,
      senderId: item.senderId,
      clientId: generateClientId('txt'),
      messageType: 'text',
      body: item.body,
      replyToMessageId: item.replyToMessageId || null,
      metadata,
    });
    removeScheduledMessage(item.id);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(SCHEDULED_SENT_EVENT, {
          detail: { conversationId: item.conversationId, message: sent },
        })
      );
    }
    return sent;
  } catch {
    return null;
  } finally {
    inflightIds.delete(item.id);
  }
}

export async function flushDueScheduledMessages(senderId: string): Promise<void> {
  if (!senderId) return;
  const now = Date.now();
  const due = readAllRaw().filter(
    (item) => item.senderId === senderId && item.scheduledFor <= now && !inflightIds.has(item.id)
  );
  for (const item of due) {
    await sendScheduledMessageNow(item);
  }
}

export function formatScheduledTimeLabel(ts: number): string {
  const target = new Date(ts);
  const now = new Date();
  const hh = String(target.getHours()).padStart(2, '0');
  const mm = String(target.getMinutes()).padStart(2, '0');

  const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const tomorrowKey = `${tomorrow.getFullYear()}-${tomorrow.getMonth()}-${tomorrow.getDate()}`;
  const targetKey = `${target.getFullYear()}-${target.getMonth()}-${target.getDate()}`;

  if (targetKey === todayKey) {
    return `Bugün ${hh}:${mm}`;
  }
  if (targetKey === tomorrowKey) {
    return `Yarın ${hh}:${mm}`;
  }
  const day = String(target.getDate()).padStart(2, '0');
  const month = target.toLocaleDateString('tr-TR', { month: 'long' });
  return `${day} ${month} ${hh}:${mm}`;
}
