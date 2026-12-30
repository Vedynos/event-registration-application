# event-registration-application

Projeto de Desenvolvimento Web — **Universidade Autónoma de Lisboa (UAL)**

Aplicação web de registo de participantes num evento (**Conferência SuperIA 2027**) com persistência em **Firebase (Cloud Firestore)**, pagamentos em ambiente de teste (**Stripe Checkout Sandbox** com verificação do lado do servidor e webhook idempotente) e **área de gestão protegida para o organizador**.

## Autores (Grupo de 3)
* **Bruno Rocha** —   Aluno N.º `[30014240]`
* **Paulo Tavares** — Aluno N.º `[PREENCHER]`
* **Sony Kafuta** — N.º `[PREENCHER]`

## Versão Submetida e Relatório Final
* **Relatório Final (PDF):** [docs/relatorio.pdf](docs/relatorio.pdf) *(adicionar o PDF final em `docs/` antes da entrega)*
* **Versão avaliada (commit/tag):** `[PREENCHER com commit hash ou release tag final]`

---

## Funcionalidades Implementadas
* **Página do evento (`/`):** apresenta nome, descrição detalhada, data, local, preço (`50,00 €` / `EUR`), oradores convidados (com fotografias e biografia ao passar o rato), indicador de sessão ativa quando o organizador está autenticado e modal `<dialog>` de inscrição.
* **Formulário com validação cliente + servidor:** valida nome completo obrigatório e formato de email no browser (`public/js/app.js`) e no servidor (`POST /api/register`).
* **Base de dados Cloud Firestore:** guarda cada inscrição com identificador único, nome, email normalizado, data de registo (`createdAt`), estado de pagamento (`pending`/`paid`) e `paidAt`.
  * Impede inscrições duplicadas com o mesmo email (HTTP `409`); caso exista uma inscrição ainda pendente, permite **retomar o pagamento** (`POST /api/payments/resume`) sem criar um segundo registo.
  * Permite participantes diferentes com o mesmo nome.
  * Mantém os dados persistidos entre reinícios do servidor.
* **Pagamentos em ambiente de teste (Stripe Sandbox):**
  * Taxa fixa (`50,00 €` em `EUR`) definida exclusivamente no servidor.
  * Redirecionamento para o **Stripe Checkout** em modo de teste (sem pagamentos reais nem armazenamento de dados de cartão).
  * **Confirmação server-side e idempotente:** o estado só muda para `paid` após o servidor confirmar o pagamento junto do Stripe — quer via **Webhook** (`POST /api/webhook`, validado com `PAYMENT_WEBHOOK_SECRET`), quer via verificação direta na API do Stripe (`GET /api/payments/verify?session_id=...`). Processar a mesma confirmação duas vezes não duplica registos nem valores.
  * Ao confirmar o pagamento, é apresentada uma **janela modal de confirmação** com os dados do participante e referência da inscrição; cancelar o checkout mantém a inscrição como pendente (não paga) e apresenta feedback claro ao utilizador.
* **Área do Organizador (`/organiser` e `/organiser/login`):**
  * Autenticação baseada em sessão (`express-session`) com palavra-passe armazenada apenas em **hash `scrypt`** (`ORGANISER_PASSWORD_HASH` no `.env`), sem credenciais no JavaScript do cliente.
  * Proteção no servidor tanto da página HTML (`server/views/organiser.html` fora de `public/`) como da API (`GET /api/organiser/registrations` devolve `401` sem sessão).
  * Tabela de inscritos (nome, email, data de registo, estado e data de pagamento), contadores (total de inscrições, pagas, pendentes e valor total pago em ambiente de teste), pesquisa/filtro e exportação CSV.

---

## Estrutura do Projeto
```text
.
├── public/                        # Ficheiros públicos estáticos (Frontend)
│   ├── index.html                 # Página principal do evento e modal de inscrição
│   ├── login.html                 # Página de login do organizador
│   ├── css/
│   │   └── style.css              # Estilos globais, modal, login e painel
│   └── js/
│       ├── app.js                 # Modal, validação, registo e retorno do Stripe
│       ├── login.js               # Autenticação do organizador
│       └── organiser.js           # Tabela, resumo financeiro, filtros e CSV
├── server/                        # Backend (Node.js + Express + Firestore + Stripe)
│   ├── auth/
│   │   └── password.js            # Hashing e verificação segura (crypto.scrypt)
│   ├── db/
│   │   └── index.js               # Inicialização do Firebase Admin SDK / Firestore
│   ├── routes/
│   │   ├── registrations.js       # POST /api/register, /api/payments/resume e GET /api/payments/verify
│   │   ├── organiser.js           # Login, logout, sessão e GET /api/organiser/registrations
│   │   └── webhook.js             # POST /api/webhook (assinatura Stripe verificada)
│   ├── services/
│   │   └── payments.js            # Cliente Stripe e confirmação idempotente no Firestore
│   ├── scripts/
│   │   └── hash-password.js       # Utilitário CLI para gerar ORGANISER_PASSWORD_HASH
│   ├── views/
│   │   └── organiser.html         # Página do organizador (servida apenas após login)
│   ├── index.js                   # Ponto de entrada do servidor Express
│   ├── package.json               # Dependências e scripts npm
│   └── serviceAccountKey.json     # Chave privada Firebase (NÃO versionada)
├── docs/                          # Relatório final em PDF e diagramas
├── .env.example                   # Modelo de variáveis de ambiente (placeholders)
├── .gitignore
└── README.md
```

---

## Pré-requisitos
* **Node.js** (v18 ou superior) e **npm**.
* Um projeto **Firebase** com **Cloud Firestore** ativado (modo produção).
* Uma conta **Stripe** em modo de teste (**Test Mode / Sandbox**).

---

## Instalação e Configuração Local

### 1. Instalar dependências do servidor
```bash
cd server
npm install
```
*(No Windows PowerShell, caso a execução de scripts esteja bloqueada, usar `npm.cmd install`.)*

### 2. Configurar a Base de Dados (Firebase / Cloud Firestore)
1. Aceder à [Consola Firebase](https://console.firebase.google.com/) e criar (ou abrir) um projeto.
2. Em **Build → Firestore Database**, criar a base de dados em **Production mode** (a coleção `registrations` é criada automaticamente no primeiro registo).
3. Em **Definições do projeto → Contas de serviço**, clicar em **Gerar nova chave privada**.
4. Guardar o ficheiro JSON transferido como `server/serviceAccountKey.json`.

### 3. Configurar o Stripe (Ambiente de Teste / Sandbox)
1. Aceder ao [Dashboard do Stripe](https://dashboard.stripe.com/) e ativar o **Test mode**.
2. Em **Developers → API keys**, copiar a chave secreta de teste (`sk_test_...`) e a chave pública (`pk_test_...`).
3. *(Opcional para testar o webhook localmente)* Com o [Stripe CLI](https://stripe.com/docs/stripe-cli):
   ```bash
   stripe listen --forward-to localhost:3000/api/webhook
   ```
   Copiar o segredo devolvido (`whsec_...`) para `PAYMENT_WEBHOOK_SECRET`.
   *(Mesmo sem Stripe CLI, ao regressar do checkout o servidor verifica diretamente a sessão através da API do Stripe em `GET /api/payments/verify`.)*

### 4. Criar ou aceder à conta de Organizador de teste (password com hash)
Por segurança, a palavra-passe do organizador **nunca é guardada em texto limpo** no `.env` nem no código do browser — o servidor apenas aceita um hash `scrypt` (`ORGANISER_PASSWORD_HASH`).

Cada colega ou avaliador pode configurar a conta de organizador no seu `.env` local de duas formas:

* **Opção A — Gerar uma palavra-passe própria (recomendado):**
  Na pasta `server/`, executar:
  ```bash
  cd server
  npm run hash-password -- "A_TUA_PASSWORD"
  ```
  *(No Windows PowerShell, usar `npm.cmd run hash-password -- "A_TUA_PASSWORD"`.)*  
  O comando imprime uma linha `ORGANISER_PASSWORD_HASH=scrypt$...` — basta colá-la no ficheiro `.env` local e definir `ORGANISER_USERNAME=admin`.

* **Opção B — Conta de teste pronta a usar (apenas para avaliação local):**
  * **Utilizador:** `admin`
  * **Palavra-passe:** `SuperIA2027!`
  * Colocar no `.env` local:
    ```env
    ORGANISER_USERNAME=admin
    ORGANISER_PASSWORD_HASH=scrypt$7656fc0a4a6f31e9c20023d1feb589a4$a99af9f9d2d0700ad01338d010229f31567b68d6908236fa61e554a9a39a9b30b1555e200f87e6b47a58e31fd8f8a3b571f3d95ec5e0a9677804d178af6c2b1e
    ```

### 5. Configurar o ficheiro `.env`
Copiar `.env.example` para `.env` na raiz do projeto e preencher todos os campos:
```env
PORT=3000
FIREBASE_PROJECT_ID=o-teu-project-id
FIREBASE_SERVICE_ACCOUNT_PATH=./serviceAccountKey.json
SESSION_SECRET=uma_string_aleatoria_longa
ORGANISER_USERNAME=admin
ORGANISER_PASSWORD_HASH=scrypt$...
PAYMENT_PUBLIC_KEY=pk_test_...
PAYMENT_SECRET_KEY=sk_test_...
PAYMENT_WEBHOOK_SECRET=whsec_...
```

---

## Arrancar a Aplicação
Na pasta `server/`:
```bash
npm start
```
*(Ou `node index.js` / `npm.cmd start` no PowerShell.)*

A aplicação ficará disponível em:
* **Página do evento:** `http://localhost:3000`
* **Login do organizador:** `http://localhost:3000/organiser/login`
* **Painel do organizador (protegido):** `http://localhost:3000/organiser`
* **Estado do servidor e BD:** `http://localhost:3000/api/health`

### Testar Pagamentos no Stripe Sandbox
Durante o Stripe Checkout em modo de teste, usar os cartões de teste oficiais do Stripe (ex.: `4242 4242 4242 4242`, qualquer data futura e qualquer CVC de 3 dígitos). **Não são efetuados pagamentos reais.**
