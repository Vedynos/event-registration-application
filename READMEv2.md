# event-registration-application
Projeto de Desenvolvimento Web — Universidade Autónoma de Lisboa (UAL)

Aplicação web de registo de participantes num evento com persistência em **Firebase (Cloud Firestore)**, integração de pagamentos em ambiente de teste (**Stripe Sandbox**) e área de gestão para o organizador (em desenvolvimento).

> **Nota:** O tema atual da página (**Conferência SuperIA 2027 – Universidade Autónoma de Lisboa**) é provisório e pode ser revisto pelo grupo.

## O que já foi feito
* **Frontend estático (`public/`):** página principal do evento (`index.html`, `css/style.css`, `js/app.js`) com informações-chave (data, local, preço de `50,00 €`, limite de `150` participantes e data limite de inscrição) e secção de oradores.
* **Modal de inscrição (`<dialog>`):** recolha de nome completo e email com bloqueio do fundo, validação no cliente (JavaScript) e envio via `fetch` para `/api/register`.
* **Servidor backend (`server/`):** aplicação em **Node.js + Express** que serve os ficheiros estáticos de `public/`, gere sessões (`express-session`) e expõe:
  * `GET /api/health` — verificação do estado do servidor e da ligação ao Firestore.
  * `POST /api/register` — validação no servidor, verificação do limite de `150` lugares (contando inscrições `pending` e `paid`), criação do documento no Firestore e geração da sessão de pagamento no Stripe.
* **Base de dados (Firebase / Cloud Firestore):** ligação efetuada exclusivamente no servidor através do **Firebase Admin SDK** (`server/db/index.js`), com o Firestore configurado em modo de produção (sem acesso direto do navegador).
* **Pagamentos em ambiente de teste (Stripe Sandbox):** criação dinâmica de sessões **Stripe Checkout** (`50,00 €` em `EUR`) com devolução de `checkoutUrl` para redirecionamento do utilizador. **Não são efetuados pagamentos reais.**

## Próximos passos
* **Webhook do Stripe (`POST /api/webhook`):** processar `checkout.session.completed` (e, opcionalmente, `checkout.session.expired`) com verificação de assinatura (`PAYMENT_WEBHOOK_SECRET`) para atualizar automaticamente o estado da inscrição no Firestore de `pending` para `paid` e preencher `paidAt`.
* **Feedback no retorno ao site:** ler os parâmetros `?payment=success` e `?payment=cancelled` no `app.js` para apresentar uma mensagem de confirmação ou cancelamento após o checkout.
* **Login e painel de gestão do organizador:** proteger as rotas administrativas com sessão (`ORGANISER_USERNAME`, `ORGANISER_PASSWORD` e `SESSION_SECRET`) para listar participantes, estados de pagamento e vagas disponíveis.

## Estrutura do Projeto
```text
.
├── public/                      # Frontend (ficheiros estáticos)
│   ├── index.html               # Página principal do evento e modal de inscrição
│   ├── css/
│   │   └── style.css            # Estilos da página e do modal
│   └── js/
│       └── app.js               # Controlo do modal, validação e pedidos HTTP
├── server/                      # Backend (Node.js, Express, Firestore e Stripe)
│   ├── db/
│   │   └── index.js             # Inicialização do Firebase Admin SDK / Firestore
│   ├── routes/
│   │   └── registrations.js     # Rota POST /api/register e criação da sessão Stripe
│   ├── index.js                 # Ponto de entrada do servidor Express
│   ├── package.json             # Dependências e script npm start
│   └── serviceAccountKey.json   # Chave privada do Firebase (NÃO versionada / no .gitignore)
├── docs/                        # Relatório final em PDF e diagramas de arquitetura
│   └── .gitkeep
├── .env.example                 # Modelo de variáveis de ambiente (sem credenciais reais)
├── .gitignore                   # Ficheiros e pastas ignorados pelo Git
└── README.md                    # Documentação principal