-- ============================================================================
-- Reka 0.1.4 Alpha — Notlar ve Yorumlar için Sesli Mesaj Depolama MIME İzni
-- Non-destructive migration on top of 001..048
-- ============================================================================

update storage.buckets
set
  allowed_mime_types = array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'video/mp4',
    'video/webm',
    'video/quicktime',
    'video/3gpp',
    'video/x-matroska',
    'audio/webm',
    'audio/wav',
    'audio/x-wav',
    'audio/mp4',
    'audio/x-m4a',
    'audio/aac',
    'audio/mpeg',
    'audio/ogg'
  ]
where id in ('post-media', 'story-media');
