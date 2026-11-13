-- Pedidos de acesso pela tela de login: a conta só funciona depois que um administrador aprova.
alter table usuarios add column aprovado boolean not null default true;
alter table usuarios add column solicitado_em timestamptz;

alter table notificacoes drop constraint notificacoes_tipo_check;
alter table notificacoes add constraint notificacoes_tipo_check
  check (tipo in ('cliente', 'consulta', 'contato', 'anuncio', 'imovel', 'acesso'));
