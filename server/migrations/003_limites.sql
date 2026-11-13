-- Limites de tentativas (login, formulários) guardados no banco,
-- para funcionarem mesmo com várias instâncias do servidor (Vercel).
create table tentativas (
  id        bigserial primary key,
  chave     text not null,
  criado_em timestamptz not null default now()
);
create index tentativas_chave_idx on tentativas (chave, criado_em);
alter table tentativas enable row level security;
