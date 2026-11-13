-- Criterium Imobiliária — estrutura inicial do banco (PostgreSQL 14+)

-- Usuários do painel (administradores e atendentes). Não há cadastro público.
create table usuarios (
  id            serial primary key,
  nome          text not null check (length(nome) between 2 and 120),
  email         text not null check (position('@' in email) > 1),
  senha_hash    text not null,
  papel         text not null default 'atendente' check (papel in ('admin', 'atendente')),
  ativo         boolean not null default true,
  ultimo_acesso timestamptz,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index usuarios_email_uq on usuarios (lower(email));

-- Sessões de login. Guardamos só o hash SHA-256 do token; o token fica no cookie httpOnly.
create table sessoes (
  id         text primary key,
  usuario_id int not null references usuarios(id) on delete cascade,
  criado_em  timestamptz not null default now(),
  expira_em  timestamptz not null,
  ip         text,
  user_agent text
);
create index sessoes_usuario_idx on sessoes (usuario_id);
create index sessoes_expira_idx on sessoes (expira_em);

-- Tokens de recuperação de senha (hash SHA-256, uso único, 1 hora).
create table tokens_senha (
  id         text primary key,
  usuario_id int not null references usuarios(id) on delete cascade,
  expira_em  timestamptz not null,
  usado_em   timestamptz,
  criado_em  timestamptz not null default now()
);

-- Imóveis
create sequence imoveis_codigo_seq start 1001;

create table imoveis (
  id                   serial primary key,
  codigo               text not null unique,
  titulo               text not null check (length(titulo) between 3 and 160),
  finalidade           text not null check (finalidade in ('venda', 'locacao')),
  tipo                 text not null,
  status               text not null default 'disponivel'
                       check (status in ('disponivel', 'reservado', 'vendido', 'alugado', 'inativo')),
  publicado            boolean not null default false,
  publicado_em         timestamptz,
  destaque             boolean not null default false,
  prioridade           int not null default 0,
  resumo               text,
  descricao            text,
  valor_venda          numeric(14, 2) check (valor_venda >= 0),
  valor_aluguel        numeric(14, 2) check (valor_aluguel >= 0),
  valor_condominio     numeric(12, 2) check (valor_condominio >= 0),
  valor_iptu           numeric(12, 2) check (valor_iptu >= 0),
  cep                  text,
  estado               text not null default 'SP',
  cidade               text not null default 'São Paulo',
  bairro               text,
  regiao               text,
  rua                  text,
  numero               text,
  complemento          text,
  mostrar_endereco     boolean not null default false,
  quartos              int not null default 0 check (quartos >= 0),
  suites               int not null default 0 check (suites >= 0),
  banheiros            int not null default 0 check (banheiros >= 0),
  vagas                int not null default 0 check (vagas >= 0),
  area_util            numeric(10, 2) check (area_util >= 0),
  area_total           numeric(10, 2) check (area_total >= 0),
  mobiliado            boolean not null default false,
  aceita_financiamento boolean not null default false,
  aceita_permuta       boolean not null default false,
  comodidades          text[] not null default '{}',
  criado_por           int references usuarios(id) on delete set null,
  atualizado_por       int references usuarios(id) on delete set null,
  criado_em            timestamptz not null default now(),
  atualizado_em        timestamptz not null default now()
);
create index imoveis_vitrine_idx on imoveis (publicado, status);
create index imoveis_bairro_idx on imoveis (bairro);
create index imoveis_finalidade_idx on imoveis (finalidade);

-- Fotos: a de menor "ordem" é a principal (capa).
create table imovel_fotos (
  id        serial primary key,
  imovel_id int not null references imoveis(id) on delete cascade,
  arquivo   text not null,          -- prefixo dos arquivos gerados (…-1600.webp e …-720.webp)
  largura   int,
  altura    int,
  ordem     int not null default 0,
  criado_em timestamptz not null default now()
);
create index imovel_fotos_idx on imovel_fotos (imovel_id, ordem);

-- Clientes (CRM)
create table clientes (
  id                  serial primary key,
  nome                text not null check (length(nome) between 2 and 160),
  email               text,
  telefone            text,
  telefone_norm       text,          -- só dígitos, sem DDI 55 — usado para evitar duplicados
  whatsapp            text,
  origem              text not null default 'manual'
                      check (origem in ('site_interesse', 'site_contato', 'site_anuncio', 'manual', 'whatsapp', 'telefone', 'indicacao', 'portal', 'outro')),
  finalidade          text check (finalidade in ('compra', 'locacao', 'vender', 'anunciar_locacao')),
  tipo_desejado       text,
  regiao_desejada     text,
  preco_min           numeric(14, 2),
  preco_max           numeric(14, 2),
  quartos_desejados   int,
  imovel_interesse_id int references imoveis(id) on delete set null,
  observacoes         text,
  status              text not null default 'novo'
                      check (status in ('novo', 'primeiro_atendimento', 'em_negociacao', 'visita_agendada', 'proposta_enviada', 'fechado', 'nao_interessado')),
  responsavel_id      int references usuarios(id) on delete set null,
  ultimo_contato_em   timestamptz,
  criado_em           timestamptz not null default now(),
  atualizado_em       timestamptz not null default now()
);
create index clientes_email_idx on clientes (lower(email));
create index clientes_tel_idx on clientes (telefone_norm);
create index clientes_status_idx on clientes (status);
create index clientes_criado_idx on clientes (criado_em);

-- Consultas e formulários recebidos pelo site
create table consultas (
  id             serial primary key,
  cliente_id     int references clientes(id) on delete set null,
  imovel_id      int references imoveis(id) on delete set null,
  imovel_codigo  text,              -- cópia, para o histórico sobreviver à exclusão do imóvel
  imovel_titulo  text,
  tipo           text not null check (tipo in ('interesse', 'contato', 'anuncio')),
  nome           text not null,
  email          text,
  telefone       text,
  assunto        text,
  mensagem       text,
  melhor_horario text,
  dados          jsonb not null default '{}'::jsonb,
  status         text not null default 'pendente'
                 check (status in ('pendente', 'em_atendimento', 'respondido', 'convertido', 'arquivado')),
  observacoes    text,
  responsavel_id int references usuarios(id) on delete set null,
  pagina         text,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now()
);
create index consultas_status_idx on consultas (status);
create index consultas_criado_idx on consultas (criado_em);
create index consultas_cliente_idx on consultas (cliente_id);
create index consultas_imovel_idx on consultas (imovel_id);

-- Histórico de atendimento do cliente
create table interacoes (
  id          serial primary key,
  cliente_id  int not null references clientes(id) on delete cascade,
  consulta_id int references consultas(id) on delete set null,
  usuario_id  int references usuarios(id) on delete set null,
  tipo        text not null check (tipo in ('nota', 'contato', 'status', 'consulta', 'atribuicao', 'sistema')),
  canal       text check (canal in ('whatsapp', 'telefone', 'email', 'presencial', 'outro')),
  descricao   text not null,
  criado_em   timestamptz not null default now()
);
create index interacoes_cliente_idx on interacoes (cliente_id, criado_em desc);

-- Notificações do painel (leitura individual por usuário)
create table notificacoes (
  id        serial primary key,
  tipo      text not null check (tipo in ('cliente', 'consulta', 'contato', 'anuncio', 'imovel')),
  titulo    text not null,
  mensagem  text,
  link      text,
  criado_em timestamptz not null default now()
);
create index notificacoes_criado_idx on notificacoes (criado_em desc);

create table notificacoes_lidas (
  notificacao_id int not null references notificacoes(id) on delete cascade,
  usuario_id     int not null references usuarios(id) on delete cascade,
  lida_em        timestamptz not null default now(),
  primary key (notificacao_id, usuario_id)
);

-- Registro de alterações (auditoria)
create table atividades (
  id          serial primary key,
  usuario_id  int references usuarios(id) on delete set null,
  usuario_nome text,
  acao        text not null,
  entidade    text,
  entidade_id int,
  descricao   text not null,
  criado_em   timestamptz not null default now()
);
create index atividades_criado_idx on atividades (criado_em desc);

-- Configurações do site (chave → valor JSON)
create table configuracoes (
  chave          text primary key,
  valor          jsonb not null,
  atualizado_em  timestamptz not null default now(),
  atualizado_por int references usuarios(id) on delete set null
);

insert into configuracoes (chave, valor) values
  ('nome',               '"Criterium Imobiliária"'),
  ('slogan',             '"Há mais de 40 anos conectando pessoas a novas possibilidades no mercado imobiliário."'),
  ('telefone',           '"(11) 2646-5966"'),
  ('whatsapp',           '"551126465966"'),
  ('email_vendas',       '"vendas@criteriumimobiliaria.com.br"'),
  ('email_locacao',      '"locacao@criteriumimobiliaria.com.br"'),
  ('endereco_rua',       '"Rua Rodovalho Junior, 252"'),
  ('endereco_bairro',    '"Penha de França"'),
  ('endereco_cidade',    '"São Paulo"'),
  ('endereco_uf',        '"SP"'),
  ('cep',                '"03605-000"'),
  ('creci',              '"04402-J"'),
  ('horario',            '"Segunda a sexta, das 9h às 18h"'),
  ('instagram',          '"https://www.instagram.com/criterium.imobiliaria/"'),
  ('facebook',           '""'),
  ('linkedin',           '""'),
  ('youtube',            '""'),
  ('area_cliente_url',   '"https://locacaonet.basissistemas.com.br/locacao/login.xhtml?res=240"'),
  ('logo_url',           '"https://criteriumimobiliaria.com.br/wp-content/uploads/2023/02/logotipo-criterium.webp"'),
  ('exibir_negociados',  'false');
