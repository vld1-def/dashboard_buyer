-- Спільна бібліотека хуків (і всього uq_clips): Share робить файл видимим усім баєрам.
alter table public.uq_clips add column if not exists shared boolean not null default false;
drop policy if exists uqc_read on public.uq_clips;
create policy uqc_read on public.uq_clips for select using (auth.uid() = created_by or shared);
drop policy if exists uqc_update on public.uq_clips;
create policy uqc_update on public.uq_clips for update using (auth.uid() = created_by) with check (auth.uid() = created_by);
-- спільна тека сховища: shared/... читають усі, хто увійшов; кладе будь-хто, прибирає власник
drop policy if exists lmedia_shared_read on storage.objects;
create policy lmedia_shared_read on storage.objects for select to authenticated
  using (bucket_id = 'launch-media' and split_part(name, '/', 1) = 'shared');
drop policy if exists lmedia_shared_write on storage.objects;
create policy lmedia_shared_write on storage.objects for insert to authenticated
  with check (bucket_id = 'launch-media' and split_part(name, '/', 1) = 'shared');
drop policy if exists lmedia_shared_delete on storage.objects;
create policy lmedia_shared_delete on storage.objects for delete to authenticated
  using (bucket_id = 'launch-media' and split_part(name, '/', 1) = 'shared' and owner = auth.uid());
