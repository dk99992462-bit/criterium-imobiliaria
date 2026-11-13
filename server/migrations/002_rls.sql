-- Defesa em profundidade: liga Row Level Security em todas as tabelas, sem políticas.
-- O backend conecta como dono das tabelas (que ignora RLS) e continua funcionando.
-- Qualquer outro papel — por exemplo as chaves "anon" e "authenticated" do Supabase/PostgREST —
-- fica sem acesso a nenhuma linha, mesmo que a API pública do Supabase esteja ativa.
alter table usuarios           enable row level security;
alter table sessoes            enable row level security;
alter table tokens_senha       enable row level security;
alter table imoveis            enable row level security;
alter table imovel_fotos       enable row level security;
alter table clientes           enable row level security;
alter table consultas          enable row level security;
alter table interacoes         enable row level security;
alter table notificacoes       enable row level security;
alter table notificacoes_lidas enable row level security;
alter table atividades         enable row level security;
alter table configuracoes      enable row level security;
alter table schema_migrations  enable row level security;
