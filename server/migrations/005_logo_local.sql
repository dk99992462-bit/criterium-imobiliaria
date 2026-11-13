-- O logotipo padrão passa a ser servido pelo próprio site (400 px, WebP otimizado),
-- em vez do arquivo de 917 px do site antigo. Só troca se ainda for o padrão.
update configuracoes
   set valor = '"/assets/img/site/logo-criterium.webp"'::jsonb, atualizado_em = now()
 where chave = 'logo_url'
   and valor = '"https://criteriumimobiliaria.com.br/wp-content/uploads/2023/02/logotipo-criterium.webp"'::jsonb;
