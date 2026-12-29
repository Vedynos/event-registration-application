require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const path = require('path');
const registrationsRouter = require('./routes/registrations');
const express = require('express');
const session = require('express-session');
const { initDatabase } = require('./db');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const publicDir = path.resolve(__dirname, '../public');

if (!process.env.SESSION_SECRET) {
    console.warn('Aviso: SESSION_SECRET não definido no .env. A usar chave temporária para desenvolvimento.');
}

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
app.use(express.static(publicDir));

app.get('/api/health', async (_req, res) => {
    try {
        await initDatabase();
        res.json({ ok: true, database: 'connected' });
    } catch (error) {
        console.error('Erro no healthcheck:', error);
        res.status(500).json({ ok: false, database: 'error' });
    }
});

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