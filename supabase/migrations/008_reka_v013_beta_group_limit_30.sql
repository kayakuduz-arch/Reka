-- ============================================================================
-- Reka 0.1.3 Beta — Grup üye kapasitesini 20 -> 30 kişiye çıkarır
-- Supabase SQL Editor üzerinden idempotent olarak çalıştırılabilir.
-- ============================================================================

-- 1) create_group_conversation: Maks 30 üye
create or replace function public.create_group_conversation(
  p_title text,
  p_member_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_clean_title text := btrim(coalesce(p_title, ''));
  v_conv_id uuid;
  v_distinct_ids uuid[];
  v_member_id uuid;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '42501';
  end if;
  if char_length(v_clean_title) < 1 or char_length(v_clean_title) > 60 then
    raise exception 'INVALID_GROUP_TITLE' using errcode = '22023';
  end if;

  select array_agg(distinct uid) into v_distinct_ids
  from unnest(coalesce(p_member_ids, array[]::uuid[]) || array[v_uid]) as uid
  where uid is not null;

  if array_length(v_distinct_ids, 1) < 2 then
    raise exception 'MIN_GROUP_MEMBERS_2' using errcode = '22023';
  end if;
  if array_length(v_distinct_ids, 1) > 30 then
    raise exception 'MAX_GROUP_MEMBERS_30' using errcode = '23514';
  end if;

  insert into public.conversations (kind, title, created_by, invite_token, invite_enabled)
  values (
    'group',
    v_clean_title,
    v_uid,
    encode(gen_random_bytes(12), 'hex'),
    true
  )
  returning id into v_conv_id;

  foreach v_member_id in array v_distinct_ids loop
    if v_member_id = v_uid or not public.is_blocked_between(v_uid, v_member_id) then
      insert into public.conversation_members (conversation_id, user_id, role, visible_from_at)
      values (
        v_conv_id,
        v_member_id,
        case when v_member_id = v_uid then 'admin' else 'member' end,
        now()
      )
      on conflict (conversation_id, user_id) do nothing;
    end if;
  end loop;

  insert into public.messages (
    client_id, conversation_id, sender_id, message_type, body, metadata
  ) values (
    'sys-group-create-' || v_conv_id::text,
    v_conv_id,
    v_uid,
    'system',
    'Grup sohbeti oluşturuldu.',
    jsonb_build_object('event', 'group_created', 'title', v_clean_title)
  );

  return v_conv_id;
end;
$$;

-- 2) manage_group_member: Maks 30 üye + Kurucu koruması + Yöneticiliği kaldırma (remove_admin)
create or replace function public.manage_group_member(
  p_conversation_id uuid,
  p_action text,
  p_target_user_id uuid default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_created_by uuid;
  v_member_count integer;
  v_new_token text;
  v_target_username text;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '42501';
  end if;

  select created_by into v_created_by
  from public.conversations
  where id = p_conversation_id;

  if p_action = 'leave' then
    update public.conversation_members
    set left_at = now()
    where conversation_id = p_conversation_id and user_id = v_uid;

    insert into public.messages (client_id, conversation_id, sender_id, message_type, body, metadata)
    values (
      'sys-leave-' || gen_random_uuid()::text,
      p_conversation_id,
      v_uid,
      'system',
      'Gruptan ayrıldı.',
      jsonb_build_object('event', 'member_left', 'user_id', v_uid)
    );
    return 'left';
  end if;

  if not public.is_conversation_admin(p_conversation_id, v_uid) and v_uid <> v_created_by then
    raise exception 'ADMIN_REQUIRED' using errcode = '42501';
  end if;

  if p_action = 'add' and p_target_user_id is not null then
    select count(*) into v_member_count
    from public.conversation_members
    where conversation_id = p_conversation_id and left_at is null;
    if v_member_count >= 30 then
      raise exception 'MAX_GROUP_MEMBERS_30' using errcode = '23514';
    end if;

    insert into public.conversation_members (conversation_id, user_id, role, visible_from_at, left_at)
    values (p_conversation_id, p_target_user_id, 'member', now(), null)
    on conflict (conversation_id, user_id) do update
    set left_at = null, visible_from_at = now();

    select username into v_target_username from public.profiles where id = p_target_user_id;
    insert into public.messages (client_id, conversation_id, sender_id, message_type, body, metadata)
    values (
      'sys-add-' || gen_random_uuid()::text,
      p_conversation_id,
      v_uid,
      'system',
      '@' || coalesce(v_target_username, 'kullanici') || ' gruba eklendi.',
      jsonb_build_object('event', 'member_added', 'user_id', p_target_user_id)
    );
    return 'added';
  elsif p_action = 'remove' and p_target_user_id is not null then
    -- Kimse (yöneticiler dahil) grubu kuran kişiyi çıkaramaz!
    if p_target_user_id = v_created_by then
      raise exception 'FOUNDER_PROTECTED' using errcode = '42501';
    end if;

    update public.conversation_members
    set left_at = now()
    where conversation_id = p_conversation_id and user_id = p_target_user_id;

    select username into v_target_username from public.profiles where id = p_target_user_id;
    insert into public.messages (client_id, conversation_id, sender_id, message_type, body, metadata)
    values (
      'sys-rem-' || gen_random_uuid()::text,
      p_conversation_id,
      v_uid,
      'system',
      '@' || coalesce(v_target_username, 'kullanici') || ' gruptan çıkarıldı.',
      jsonb_build_object('event', 'member_removed', 'user_id', p_target_user_id)
    );
    return 'removed';
  elsif p_action = 'make_admin' and p_target_user_id is not null then
    -- Yönetici yapma yalnızca grubu kuran kişide!
    if v_uid <> v_created_by then
      raise exception 'FOUNDER_ONLY' using errcode = '42501';
    end if;

    update public.conversation_members
    set role = 'admin'
    where conversation_id = p_conversation_id and user_id = p_target_user_id and left_at is null;

    select username into v_target_username from public.profiles where id = p_target_user_id;
    insert into public.messages (client_id, conversation_id, sender_id, message_type, body, metadata)
    values (
      'sys-admin-' || gen_random_uuid()::text,
      p_conversation_id,
      v_uid,
      'system',
      '@' || coalesce(v_target_username, 'kullanici') || ' grup yöneticisi yapıldı.',
      jsonb_build_object('event', 'member_promoted', 'user_id', p_target_user_id)
    );
    return 'promoted';
  elsif p_action = 'remove_admin' and p_target_user_id is not null then
    -- Yöneticiliği kaldırma yalnızca grubu kuran kişide ve kurucuya uygulanamaz!
    if v_uid <> v_created_by then
      raise exception 'FOUNDER_ONLY' using errcode = '42501';
    end if;
    if p_target_user_id = v_created_by then
      raise exception 'FOUNDER_PROTECTED' using errcode = '42501';
    end if;

    update public.conversation_members
    set role = 'member'
    where conversation_id = p_conversation_id and user_id = p_target_user_id and left_at is null;

    select username into v_target_username from public.profiles where id = p_target_user_id;
    insert into public.messages (client_id, conversation_id, sender_id, message_type, body, metadata)
    values (
      'sys-demote-' || gen_random_uuid()::text,
      p_conversation_id,
      v_uid,
      'system',
      '@' || coalesce(v_target_username, 'kullanici') || ' yöneticilikten alındı.',
      jsonb_build_object('event', 'member_demoted', 'user_id', p_target_user_id)
    );
    return 'demoted';
  elsif p_action = 'rotate_invite' then
    v_new_token := encode(gen_random_bytes(12), 'hex');
    update public.conversations
    set invite_token = v_new_token, invite_enabled = true, updated_at = now()
    where id = p_conversation_id;
    return v_new_token;
  elsif p_action = 'revoke_invite' then
    update public.conversations
    set invite_enabled = false, invite_token = null, updated_at = now()
    where id = p_conversation_id;
    return 'revoked';
  end if;

  raise exception 'INVALID_GROUP_ACTION' using errcode = '22023';
end;
$$;

-- 3) join_group_by_invite: Maks 30 üye
create or replace function public.join_group_by_invite(p_invite_token text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_conv_id uuid;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '42501';
  end if;

  select id into v_conv_id
  from public.conversations
  where kind = 'group'
    and invite_enabled = true
    and invite_token = p_invite_token;

  if v_conv_id is null then
    raise exception 'INVALID_OR_REVOKED_INVITE' using errcode = '22023';
  end if;

  select count(*) into v_count
  from public.conversation_members
  where conversation_id = v_conv_id and left_at is null;

  if v_count >= 30 then
    raise exception 'MAX_GROUP_MEMBERS_30' using errcode = '23514';
  end if;

  insert into public.conversation_members (conversation_id, user_id, role, visible_from_at, left_at)
  values (v_conv_id, v_uid, 'member', now(), null)
  on conflict (conversation_id, user_id) do update
  set left_at = null, visible_from_at = now();

  return v_conv_id;
end;
$$;
