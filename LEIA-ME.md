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
api/index.js       Entrada da Vercel (reaproveita o servidor Express).
vercel.json        Build, rotas e cabeçalhos de segurança na Vercel.
data/              (gerado) Banco local e fotos enviadas — NÃO versionar.
public/            (gerado por npm run build) Arquivos estáticos publicados na Vercel.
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

Novos acessos: a pessoa pode **solicitar acesso** na tela de login (nome, e-mail e senha), mas a conta só funciona depois que um administrador aprova em **Usuários → Pedidos de acesso**, escolhendo a permissão. Os administradores também podem criar acessos diretamente. O sistema impede remover o último administrador ativo.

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

## 6. Publicar em produção (Vercel + Supabase)

| Peça | Onde fica |
|---|---|
| Site e painel (arquivos) | CDN da Vercel (`npm run build` monta a pasta `public/`) |
| API (`/api`, `data.js`) | Função da Vercel em `api/index.js`, que usa o mesmo servidor Express |
| Banco | Supabase (PostgreSQL) |
| Fotos e logotipo | Supabase Storage, bucket público `midia` (criado sozinho) |

### Passo a passo

1. **Supabase** (já criado):
   - **Banco:** botão **Connect** → **Transaction pooler** (porta 6543). Copie a URI e troque `[YOUR-PASSWORD]` pela senha do banco.
   - **Storage:** *Project Settings → API*, copie a **Project URL** e a chave **service_role**. A service_role é secreta e só vai nas variáveis da Vercel, nunca no código.
2. **Vercel**: *Add New → Project* e importe o repositório `criterium-imobiliaria`. O `vercel.json` já define o build. Em *Environment Variables*, cadastre:
   - `DATABASE_URL`: a URI do *Transaction pooler*
   - `DATABASE_SSL`: `true`
   - `SUPABASE_URL`: a Project URL
   - `SUPABASE_SERVICE_ROLE_KEY`: a chave service_role
   - `PUBLIC_URL`: o endereço final, ex.: `https://criterium-imobiliaria.vercel.app`
   - `TRUST_PROXY`: `1`
   - SMTP (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`) e `LEADS_EMAIL`: opcionais
3. **Deploy.** Na primeira visita, o servidor cria as tabelas sozinho (migrations).
4. **Primeiro administrador e imóveis**, rodados no seu computador e apontados para o banco de produção:
   - Crie o arquivo `.env.producao` (ele não vai para o GitHub) com `DATABASE_URL`, `DATABASE_SSL=true`, `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`.
   - Rode:
     ```bash
     ENV_FILE=.env.producao npm run criar-admin
     ```
     ```bash
     ENV_FILE=.env.producao npm run importar-imoveis
     ```
5. **Domínio**: na Vercel, *Settings → Domains*, adicione `www.criteriumimobiliaria.com.br` e aponte o DNS como indicado. O HTTPS é automático. O WordPress atual continua no ar até a troca do DNS. Depois da troca, atualize o `PUBLIC_URL`.

### Limites a conhecer

- **Envio de fotos:** a Vercel aceita até 4,5 MB por envio. O painel reduz as fotos no navegador (máx. 2400 px) e envia de 2 em 2. Arquivos HEIC não são reduzidos no navegador; se der erro, exporte a foto em JPG.
- **Vercel Hobby (gratuito)** é para uso não comercial pelas regras da Vercel. Para um site comercial, o indicado é o **Pro**.
- **Supabase gratuito**: 500 MB de banco e 1 GB de fotos. O projeto pausa após 7 dias **sem nenhum acesso**. O plano gratuito não tem backups para baixar; para isso existe o plano Pro.

### Alternativa: servidor próprio

Em uma VPS (ou Render/Railway com disco), rode `npm start` com Node 20+. Sem as variáveis `SUPABASE_*`, as fotos ficam no disco em `UPLOAD_DIR`.

### Checklist de produção

- [ ] HTTPS funcionando. O cookie de login só trafega em HTTPS.
- [ ] `PUBLIC_URL` correto, senão os links de recuperação de senha apontam para o lugar errado.
- [ ] SMTP configurado, para ter recuperação de senha por e-mail e avisos de novos contatos (`LEADS_EMAIL`).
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

---

## 9. Desempenho, acessibilidade e SEO técnico

- **Imagens do site** em `site/assets/img/site/` (AVIF + WebP, várias larguras), declaradas no HTML com `<picture>`/`srcset`/`sizes` e `width`/`height`. Fundos (`.bg-casa`, `.bg-predio`…) ficam no `style.css` com `image-set()`. O hero tem um recorte em retrato para celular (`hero-m-*`). Cache de 1 ano: **ao trocar uma foto, use um nome novo**.
- **LCP da Home:** a foto do hero está no HTML com `fetchpriority="high"` e `<link rel="preload">` no `<head>`; as fotos dos imóveis têm `preconnect` para o Supabase.
- **Sem bloqueio de renderização:** o build (`npm run build`) minifica o CSS e o **embute em cada página**; a fonte Inter Tight é servida pelo próprio site (`assets/fonts`, `font-display: swap`, pré-carregada); scripts com `defer`; `main.js` minificado e versionado pelo hash do conteúdo.
- **Cache:** imagens, fontes e `main.js` com `max-age=31536000, immutable` (`vercel.json`); `data.js` e a API pública com cache curto na CDN (`s-maxage` 30–60 s) — mudanças feitas no painel aparecem no site em até 1 minuto.
- **SEO/IA:** `robots.txt`, `sitemap.xml` (com os imóveis publicados) e `llms.txt` (formato llmstxt.org) são gerados pelo servidor com o `PUBLIC_URL`; endereços inexistentes respondem 404 com a página `404.html`.
