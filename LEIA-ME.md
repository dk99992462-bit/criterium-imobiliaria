# Criterium Imobiliária — Site + Painel administrativo e CRM

Um único sistema em Node.js que entrega:

- **Site público** (`site/`): o mesmo design de antes, agora alimentado pelo banco de dados.
- **Painel** em `/admin` (`admin/`): imóveis, clientes (CRM), consultas, relatórios, notificações, configurações e usuários.
- **API** em `/api` (`server/`): backend com autenticação, validação, proteção anti-spam e PostgreSQL.

```
site/              Site público (HTML, CSS, JS). Imóveis e contatos vêm da API.
admin/             Painel (HTML + CSS + JavaScript em módulos, sem build).
server/
  index.js         Servidor Express: site, /admin, /media (fotos) e /api.
  db.js            Conexão PostgreSQL (produção) ou PGlite (desenvolvimento).
  migrations/      Estrutura do banco em SQL (aplicada automaticamente ao iniciar).
  routes/          API pública (site) e API do painel.
  lib/             Autenticação, validação, fotos, contatos, e-mail.
  scripts/         migrate, criar-admin, importar-imoveis.
  seed/            Os 4 imóveis do site antigo, para importação.
  test/            Testes de ponta a ponta da API (npm test).
data/              (gerado) Banco local e fotos enviadas — NÃO versionar.
```

---

## 1. Rodar no computador (desenvolvimento)

Requisitos: **Node.js 20.12 ou mais novo**. Não precisa instalar PostgreSQL: sem `DATABASE_URL`, o sistema usa o PGlite (PostgreSQL embutido) na pasta `data/`.

```bash
npm install
```

```bash
npm run criar-admin
```

```bash
npm run importar-imoveis
```

```bash
npm run dev
```

- Site: http://localhost:3000 (ou a porta definida em `PORT` no `.env`)
- Painel: http://localhost:3000/admin

O `criar-admin` pergunta nome, e-mail e senha. `importar-imoveis` copia os 4 imóveis do site antigo (com fotos) para o banco; pode rodar de novo sem duplicar.

Testes automáticos (sobem um banco temporário e testam login, permissões, imóveis, fotos, formulários, CRM, relatórios e configurações):

```bash
npm test
```

---

## 2. Estrutura do banco

Arquivo: `server/migrations/001_estrutura_inicial.sql` (+ `002_rls.sql`). As migrations rodam sozinhas ao iniciar o servidor; também dá para rodar com `npm run migrate`.

| Tabela | Para quê |
|---|---|
| `usuarios` | Administradores e atendentes (senha com hash scrypt). |
| `sessoes` | Logins ativos (só o hash do token fica no banco). |
| `tokens_senha` | Links de recuperação de senha (uso único, 1 h). |
| `imoveis` | Todos os campos do anúncio, status, publicação, destaque e prioridade. |
| `imovel_fotos` | Fotos e ordem (a primeira é a capa). |
| `clientes` | CRM: contato, interesse, etapa, responsável. |
| `consultas` | Tudo o que chega pelos formulários do site. |
| `interacoes` | Histórico de atendimento do cliente (contatos, observações, mudanças de etapa). |
| `notificacoes`, `notificacoes_lidas` | Avisos do painel, com leitura por usuário. |
| `atividades` | Registro de quem alterou o quê. |
| `configuracoes` | Dados de contato, redes sociais, logotipo e regras de exibição do site. |

**Segurança no banco:** o site e o painel nunca falam direto com o banco; só o servidor tem a senha (`DATABASE_URL`). A migration `002_rls.sql` liga *Row Level Security* em todas as tabelas sem políticas: o servidor (dono das tabelas) funciona normalmente e qualquer outro acesso — inclusive as chaves públicas `anon`/`authenticated` do Supabase — não enxerga nenhuma linha.

---

## 3. Como o site usa o banco

| Onde | O que vem do banco |
|---|---|
| Home → destaques | `GET /api/public/imoveis?destaque=1` (sem destaques, mostra os mais recentes) |
| Home → busca | Bairros e tipos de `GET /api/public/filtros` |
| Imóveis | Filtros e ordenação feitos no servidor, com paginação ("Carregar mais") |
| Página do imóvel | `GET /api/public/imoveis/:codigo` |
| Cabeçalho, rodapé, WhatsApp, Fale conosco | `assets/js/data.js` é gerado pelo servidor com os dados de **Configurações** |
| Formulários | `POST /api/public/contato` → cliente + consulta + notificação |

**Regras de exibição:** aparece no site o imóvel **publicado** e com status **disponível** ou **reservado** (este com selo "Reservado"). **Vendido**, **alugado** e **inativo** saem do site na hora. Se preferir manter vendidos e alugados com selo, ligue *Configurações → Mostrar vendidos e alugados*. Endereço completo só aparece se "Mostrar endereço completo" estiver ligado no imóvel; senão o site mostra bairro e cidade, e a API nem envia a rua.

**Formulários do site:** interesse no imóvel (com melhor horário), Fale conosco e "Anuncie seu imóvel" (o botão da Home agora abre um formulário, com o WhatsApp como alternativa). O cliente é identificado por **e-mail ou telefone** (ignorando máscara e +55), então a mesma pessoa consultando vários imóveis fica em um só cadastro, com todas as consultas no histórico. A busca de imóveis do site não pede identificação, por isso não gera cadastro.

**Anti-spam:** campo isca invisível, tempo mínimo de preenchimento, limite de 6 envios a cada 15 minutos por IP e validação no servidor. Se aparecer spam mesmo assim, o próximo passo é ligar o Cloudflare Turnstile (gratuito).

---

## 4. Permissões

| | Administrador | Atendente |
|---|---|---|
| Dashboard, relatórios, notificações | ✔ | ✔ |
| Imóveis: cadastrar, editar, publicar, fotos | ✔ | ✔ |
| Excluir imóvel, cliente ou consulta | ✔ | — |
| Clientes e consultas: ver, atender, exportar | ✔ | ✔ |
| Configurações do site | ✔ | — |
| Usuários (criar, editar, permissões, desativar, redefinir senha) | ✔ | — |

Não existe cadastro público. Só um administrador cria acessos, e o sistema impede remover o último administrador ativo.

---

## 5. Criar o primeiro administrador

No servidor (ou no computador, apontando para o banco de produção pelo `.env`):

```bash
npm run criar-admin
```

Sem terminal interativo (por exemplo, no "Shell" da hospedagem), passe os dados em variáveis:

```bash
ADMIN_NOME="Nome Sobrenome" ADMIN_EMAIL="voce@criteriumimobiliaria.com.br" ADMIN_SENHA="UmaSenhaForte123" npm run criar-admin
```

Rodar de novo com o mesmo e-mail **redefine a senha** (útil se o único administrador esquecer a senha e o e-mail não estiver configurado). Os demais usuários são criados pelo painel, em **Usuários**.

---

## 6. Publicar em produção

Precisa de 3 coisas: **(1)** um lugar para rodar o Node.js, **(2)** um PostgreSQL e **(3)** um disco persistente para as fotos.

### Opção recomendada: Render (app) + Supabase (banco)

1. **Banco — Supabase**: crie um projeto, abra *Project Settings → Database → Connection string → URI* e copie. Use a senha do banco que você definiu.
2. **App — Render**: *New → Web Service* ligado ao repositório deste projeto.
   - Build command: `npm ci`
   - Start command: `npm start`
   - Instance: plano pago (Starter ou acima), porque discos persistentes não existem no plano gratuito.
   - *Disks*: adicione um disco (1 GB é suficiente para começar) montado em `/var/data`.
   - *Environment*: copie as variáveis do `.env.example` e preencha:
     - `DATABASE_URL` = a URI do Supabase
     - `DATABASE_SSL=true`
     - `NODE_ENV=production`
     - `PUBLIC_URL` = o endereço final
     - `TRUST_PROXY=1`
     - `UPLOAD_DIR=/var/data/uploads`
     - `DATA_DIR=/var/data`
     - os dados de SMTP
3. No *Shell* do Render, rode `npm run criar-admin` (com as variáveis `ADMIN_*`) e `npm run importar-imoveis`.
4. **Domínio**: em *Settings → Custom Domains*, adicione `www.criteriumimobiliaria.com.br` e aponte o DNS como o Render indicar. O HTTPS é automático. O site atual (WordPress) continua no ar até você trocar o DNS.

### Alternativas

- **VPS** (Hostinger, DigitalOcean, Locaweb etc.) com Node 20+, PM2 e Nginx (proxy com HTTPS via Let's Encrypt). Use um PostgreSQL local ou do Supabase/Neon. As fotos ficam no próprio disco (`UPLOAD_DIR`).
- **Railway / Fly.io**: mesmas variáveis, com um *volume* montado para `UPLOAD_DIR`.

### Checklist de produção

- [ ] `NODE_ENV=production` e HTTPS funcionando. O cookie de login só trafega em HTTPS.
- [ ] `PUBLIC_URL` correto, senão os links de recuperação de senha apontam para o lugar errado.
- [ ] SMTP configurado, para ter recuperação de senha por e-mail e avisos de novos contatos (`LEADS_EMAIL`).
- [ ] Backups: o Supabase faz backup diário do banco. Faça também backup periódico da pasta de fotos (`UPLOAD_DIR`).
- [ ] Rode uma única instância do app. Os limites anti-spam e anti-tentativas de login ficam na memória do processo.
- [ ] Depois de publicar, envie um formulário de teste pelo site e confira se ele chega em **Consultas**.

---

## 7. Segurança implementada

- Senhas com scrypt + sal. Login com limite de tentativas por IP e por conta, com resposta igual para e-mail inexistente ou senha errada.
- Sessão em cookie `HttpOnly` + `SameSite=Strict` (+ `Secure` em produção), expiração deslizante, logout que invalida no servidor, e sessões derrubadas ao desativar um usuário, mudar a permissão ou trocar a senha.
- Proteção CSRF: cabeçalho obrigatório em toda alteração + checagem de `Origin`.
- Todas as rotas `/api/admin` exigem login, e as rotas sensíveis exigem administrador. A checagem é feita no servidor, não só escondendo botões.
- Validação de todos os campos no servidor e SQL sempre parametrizado.
- Fotos validadas pelo conteúdo, com metadados removidos (EXIF/GPS) e convertidas para WebP em 1600 px e 720 px.
- Painel com Content-Security-Policy restritiva, `noindex` e sem cache.
- Recuperação de senha com token de uso único guardado só como hash, válido por 1 hora.
- Nenhuma senha ou chave no frontend. As credenciais ficam só nas variáveis de ambiente do servidor.
- Exportações de clientes ficam registradas no histórico de alterações (LGPD).

---

## 8. Observações

- As fotos institucionais do site (hero, "sobre" etc.) ainda são do Unsplash e estão em `site/assets/js/data.js` → `img`. Troque por fotos próprias da Criterium.
- As fotos antigas em `site/assets/img/imoveis/` só servem para a importação inicial. Depois de importar, podem ser apagadas.
- O arquivo `.env` deste computador tem um acesso de **teste** (`admin@teste.local`) que só existe no banco local `data/`. Ele não vai para produção.
