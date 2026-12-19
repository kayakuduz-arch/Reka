-- ============================================================================
-- Reka 0.1.4 Lite — 80 MB Dosya Yükleme Sınırı (post-media & story-media)
-- ============================================================================

update storage.buckets
set
  file_size_limit = 83886080, -- 80 MB
  allowed_mime_types = array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'video/mp4',
    'video/webm',
    'video/quicktime',
    'video/3gpp',
    'video/x-matroska'
  ]
where id in ('post-media', 'story-media');
