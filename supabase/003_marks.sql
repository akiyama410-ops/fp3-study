-- FP3級 学習アプリ 追加の設定（メモ・あとで見る・暗記カードの「覚えた」を端末どうしで同期する）
-- Supabase の「SQL Editor」にこのファイルの中身を全部貼り付けて「Run」を押します。
-- 何度実行しても大丈夫です。

create table if not exists public.user_marks (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null,
  item_id text not null,
  value text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, item_id)
);

-- 種類：あとで見る問題・あとで見る教材・教材のメモ・暗記カード
alter table public.user_marks drop constraint if exists user_marks_kind_check;
alter table public.user_marks add constraint user_marks_kind_check check (kind in ('star_q', 'star_m', 'note', 'card'));

alter table public.user_marks enable row level security;
drop policy if exists "own rows" on public.user_marks;
create policy "own rows" on public.user_marks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.user_marks from anon;
grant select, insert, update, delete on public.user_marks to authenticated;
