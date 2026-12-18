-- Keep original/RAW assets private to the photographer workspace.
-- Clients only receive signed proof previews from /api/client/collection.

alter table public.collection_photos
  drop constraint if exists collection_photos_content_type_check;

alter table public.collection_photos
  add constraint collection_photos_content_type_check check (content_type in (
    'image/jpeg', 'image/png', 'image/webp', 'image/avif',
    'image/x-adobe-dng', 'image/x-canon-cr2', 'image/x-canon-cr3',
    'image/x-nikon-nef', 'image/x-sony-arw', 'image/x-fuji-raf',
    'image/x-olympus-orf', 'image/x-panasonic-rw2', 'image/x-pentax-pef',
    'image/x-sigma-x3f'
  ));

alter table public.collection_photos
  drop constraint if exists collection_photos_file_size_check;

alter table public.collection_photos
  add constraint collection_photos_file_size_check check (file_size between 1 and 262144000);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'client-galleries',
  'client-galleries',
  false,
  262144000,
  array[
    'image/jpeg', 'image/png', 'image/webp', 'image/avif',
    'image/x-adobe-dng', 'image/x-canon-cr2', 'image/x-canon-cr3',
    'image/x-nikon-nef', 'image/x-sony-arw', 'image/x-fuji-raf',
    'image/x-olympus-orf', 'image/x-panasonic-rw2', 'image/x-pentax-pef',
    'image/x-sigma-x3f'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
