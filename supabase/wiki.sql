-- Naslag (wiki): iedereen leest, beheerders en redacteuren schrijven, alleen beheerders verwijderen.
-- Extra permissieve policies; die tellen op bij de policies hierboven.
drop policy if exists docs_wiki_insert on public.docs;
create policy docs_wiki_insert on public.docs for insert to authenticated
  with check (coll = 'wiki' and not public.is_banned() and (public.is_mod() or public.is_editor()));
drop policy if exists docs_wiki_update on public.docs;
create policy docs_wiki_update on public.docs for update to authenticated
  using (coll = 'wiki' and (public.is_mod() or public.is_editor()))
  with check (coll = 'wiki' and not public.is_banned() and (public.is_mod() or public.is_editor()));
drop policy if exists docs_wiki_delete on public.docs;
create policy docs_wiki_delete on public.docs for delete to authenticated
  using (coll = 'wiki' and public.is_mod());
