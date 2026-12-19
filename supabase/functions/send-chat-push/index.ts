// Supabase Edge Function: send-chat-push
// Yeni mesaj, mesaj isteği, tepki, bahsedilme, grup daveti ve gelen/cevapsız arama için
// sessize alma, engelleme ve kilit ekranı ön izleme kurallarına uyarak FCM/APNs push gönderir.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

interface PushPayload {
  event_id: string;
  event_type: 'message' | 'request' | 'reaction' | 'group_invite' | 'mention' | 'call';
  recipient_user_id: string;
  sender_user_id: string;
  conversation_id: string;
  title: string;
  body: string;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const fcmServerKey = Deno.env.get('FCM_SERVER_KEY') || '';

  if (!fcmServerKey) {
    return Response.json(
      {
        ok: false,
        code: 'push_provider_not_configured',
        message: 'FCM_SERVER_KEY ortam değişkeni tanımlı değil; push gönderilemedi.',
      },
      { status: 501 }
    );
  }

  const payload = (await req.json()) as PushPayload;
  const admin = createClient(supabaseUrl, serviceKey);

  // 1. Engel kontrolü
  const { data: blocked } = await admin.rpc('is_blocked_between', {
    p_a: payload.recipient_user_id,
    p_b: payload.sender_user_id,
  });
  if (blocked) {
    return Response.json({ ok: true, skipped: 'blocked' });
  }

  // 2. Sessize alma & kilit ekranı ön izleme tercihi
  const [{ data: member }, { data: settings }, { data: tokens }] = await Promise.all([
    admin
      .from('conversation_members')
      .select('muted_messages_until, muted_calls_until')
      .eq('conversation_id', payload.conversation_id)
      .eq('user_id', payload.recipient_user_id)
      .maybeSingle(),
    admin
      .from('user_message_settings')
      .select('push_enabled, lockscreen_preview')
      .eq('user_id', payload.recipient_user_id)
      .maybeSingle(),
    admin
      .from('push_device_tokens')
      .select('token, platform')
      .eq('user_id', payload.recipient_user_id)
      .eq('enabled', true),
  ]);

  if (settings && settings.push_enabled === false) {
    return Response.json({ ok: true, skipped: 'push_disabled' });
  }

  const muteUntil =
    payload.event_type === 'call'
      ? member?.muted_calls_until
      : member?.muted_messages_until;
  if (muteUntil && new Date(muteUntil).getTime() > Date.now()) {
    return Response.json({ ok: true, skipped: 'muted' });
  }

  const deviceTokens = (tokens || []).map((t) => t.token as string);
  if (deviceTokens.length === 0) {
    return Response.json({ ok: true, skipped: 'no_tokens' });
  }

  const visibleBody =
    settings?.lockscreen_preview === false ? 'Yeni bir bildirimin var' : payload.body;

  // FCM v1 / legacy köprü çağrısı (event_id ile yinelenen bildirim önleme collapse_key)
  const fcmRes = await fetch('https://fcm.googleapis.com/fcm/send', {
    method: 'POST',
    headers: {
      Authorization: `key=${fcmServerKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      registration_ids: deviceTokens,
      collapse_key: payload.event_id,
      notification: {
        title: payload.title,
        body: visibleBody,
      },
      data: {
        event_id: payload.event_id,
        event_type: payload.event_type,
        conversation_id: payload.conversation_id,
        recipient_user_id: payload.recipient_user_id,
      },
    }),
  });

  return Response.json({ ok: fcmRes.ok, status: fcmRes.status });
});
