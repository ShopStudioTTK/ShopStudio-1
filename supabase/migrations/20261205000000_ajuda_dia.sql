-- Ajuda do gerador de roteiros (2026-12-05): quantas análises cada aluna pediu no dia, para o limite
-- LIMITE_AJUDA_DIA (src/lib/limite.ts). `dia` é a data de Brasília; o dia novo começa sem linha.
-- Só o servidor escreve (POST /api/roteiro/ajuda).
create table public.ajuda_dia (
  user_id uuid not null references auth.users (id) on delete cascade,
  dia date not null,
  usos integer not null default 0 check (usos >= 0),
  primary key (user_id, dia)
);
alter table public.ajuda_dia enable row level security;
revoke all on public.ajuda_dia from anon, authenticated;
