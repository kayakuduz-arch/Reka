// Supabase Edge Function: cleanup-expired-messages
// Zamanlanmış görev (pg_cron / Supabase Scheduled Function — önerilen her 5 dakikada bir)
// Süresi dolan süreli mesajları, notları, canlı konumları ve private `chat-media` dosyalarını siler.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const cronSecret = Deno.env.get('REKA_CRON_SECRET') || '';

  if (cronSecret && req.headers.get('x-reka-cron-secret') !== cronSecret) {
    return new Response('Unauthorized', { status: 401 });
  }

  const admin = createClient(supabaseUrl, serviceKey);
  const { data, error } = await admin.rpc('purge_expired_chat_content');
  if (error) {
    return Response.json({ ok: false, error: error.message }, { status: 500 });
  }

  const paths: string[] = Array.isArray(data?.orphan_storage_paths)
    ? data.orphan_storage_paths
    : [];

  if (paths.length > 0) {
    await admin.storage.from('chat-media').remove(paths);
  }

  return Response.json({
    ok: true,
    ...data,
    removed_storage_files: paths.length,
  });
});
