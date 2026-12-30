/**
 * server/index.js
 * Ponto de entrada do servidor backend (Node.js + Express).
 * Carrega variáveis de ambiente, configura sessões, monta as rotas da API
 * (inscrições, pagamentos, webhook Stripe e área do organizador), protege a
 * página HTML do organizador e serve os ficheiros estáticos de public/.
 */
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const path = require('path');
const express = require('express');
const session = require('express-session');
const { initDatabase } = require('./db');
const registrationsRouter = require('./routes/registrations');
const { organiserRouter } = require('./routes/organiser');
const { stripeWebhookHandler } = require('./routes/webhook');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const publicDir = path.resolve(__dirname, '../public');
const viewsDir = path.resolve(__dirname, 'views');

if (!process.env.SESSION_SECRET) {
    console.warn('Aviso: SESSION_SECRET não definido no .env. A usar chave temporária para desenvolvimento.');
}

// O webhook do Stripe precisa do corpo raw para validar a assinatura criptográfica
app.post('/api/webhook', express.raw({ type: 'application/json' }), stripeWebhookHandler);

app.use(
    session({
        secret: process.env.SESSION_SECRET || 'dev-secret-change-me',
        resave: false,
        saveUninitialized: false,
        cookie: {
            httpOnly: true,
            sameSite: 'lax',
            maxAge: 1000 * 60 * 60 * 4,
        },
    })
);

app.use(express.json());
app.use('/api', registrationsRouter);
app.use('/api/organiser', organiserRouter);

// Endpoint de diagnóstico que verifica se o servidor e a ligação ao Firestore estão operacionais
app.get('/api/health', async (_req, res) => {
    try {
        await initDatabase();
        res.json({ ok: true, database: 'connected' });
    } catch (error) {
        console.error('Erro no healthcheck:', error);
        res.status(500).json({ ok: false, database: 'error' });
    }
});

// Página de login do organizador
app.get('/organiser/login', (req, res) => {
    if (req.session && req.session.organiser) {
        return res.redirect('/organiser');
    }
    res.set('Cache-Control', 'no-store');
    return res.sendFile(path.join(publicDir, 'login.html'));
});

// Página do organizador protegida no servidor (fora de public/)
app.get('/organiser', (req, res) => {
    if (!req.session || !req.session.organiser) {
        return res.redirect('/organiser/login');
    }
    res.set('Cache-Control', 'no-store');
    return res.sendFile(path.join(viewsDir, 'organiser.html'));
});

app.use(express.static(publicDir));

// Inicializa a ligação ao Firestore e coloca o servidor Express à escuta na porta configurada
async function startServer() {
    try {
        await initDatabase();
        app.listen(PORT, () => {
            console.log(`Servidor a correr em http://localhost:${PORT}`);
        });
    } catch (error) {
        console.error('Falha ao iniciar o servidor / inicializar a base de dados:', error);
        process.exit(1);
    }
}

startServer();
