/**
 * server/routes/organiser.js
 * Rotas da área reservada do organizador (/api/organiser/*):
 * gere login/logout com sessão e hash scrypt, estado da sessão e listagem
 * protegida das inscrições com o resumo financeiro dos pagamentos.
 */
const express = require('express');
const { db } = require('../db');
const { verifyPassword, safeCompareStrings } = require('../auth/password');
const { CURRENCY } = require('../services/payments');

const router = express.Router();

// Middleware que bloqueia com HTTP 401 pedidos sem sessão ativa de organizador
function requireOrganiser(req, res, next) {
    if (req.session && req.session.organiser && req.session.organiser.username) {
        return next();
    }

    return res.status(401).json({
        error: 'Acesso não autorizado. Efetue login como organizador.',
    });
}

// Converte timestamps do Firestore ou datas JS para formato ISO-8601 seguro para JSON
function toIsoString(value) {
    if (!value) return null;
    if (typeof value.toDate === 'function') {
        return value.toDate().toISOString();
    }
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

// GET /api/organiser/session — Indica ao frontend se existe uma sessão de organizador ativa
router.get('/session', (req, res) => {
    const username = req.session?.organiser?.username || null;
    res.json({
        authenticated: Boolean(username),
        username,
    });
});

// POST /api/organiser/login — Valida credenciais contra o hash scrypt no .env e cria a sessão
router.post('/login', (req, res) => {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!username || !password) {
        return res.status(400).json({
            error: 'Por favor, preencha o utilizador e a palavra-passe.',
        });
    }

    const expectedUsername = process.env.ORGANISER_USERNAME || '';
    const expectedHash = process.env.ORGANISER_PASSWORD_HASH || '';

    if (!expectedUsername || !expectedHash || !expectedHash.startsWith('scrypt$')) {
        console.error(
            'Credenciais do organizador em falta ou inválidas. Defina ORGANISER_USERNAME e ORGANISER_PASSWORD_HASH (gerado com npm run hash-password) no .env.'
        );
        return res.status(500).json({
            error: 'Conta de organizador não configurada no servidor.',
        });
    }

    const usernameMatches = safeCompareStrings(username, expectedUsername);
    const passwordMatches = verifyPassword(password, expectedHash);

    if (!usernameMatches || !passwordMatches) {
        return res.status(401).json({
            error: 'Credenciais inválidas.',
        });
    }

    req.session.regenerate((regenError) => {
        if (regenError) {
            console.error('Erro ao iniciar sessão do organizador:', regenError);
            return res.status(500).json({ error: 'Não foi possível iniciar sessão.' });
        }

        req.session.organiser = { username: expectedUsername };
        return res.json({
            ok: true,
            username: expectedUsername,
        });
    });
});

// POST /api/organiser/logout — Destrói a sessão do organizador e remove o cookie
router.post('/logout', (req, res) => {
    if (!req.session) {
        return res.json({ ok: true });
    }

    req.session.destroy((err) => {
        if (err) {
            console.error('Erro ao terminar sessão:', err);
            return res.status(500).json({ error: 'Não foi possível terminar sessão.' });
        }

        res.clearCookie('connect.sid');
        return res.json({ ok: true });
    });
});

// GET /api/organiser/registrations — Devolve todas as inscrições e totais (rota protegida)
router.get('/registrations', requireOrganiser, async (_req, res) => {
    try {
        const snapshot = await db.collection('registrations').get();

        const registrations = snapshot.docs.map((doc) => {
            const data = doc.data();
            return {
                id: doc.id,
                fullName: data.fullName || '',
                email: data.email || '',
                status: data.status || 'pending',
                amountCents: typeof data.amountCents === 'number' ? data.amountCents : 0,
                currency: data.currency || CURRENCY,
                createdAt: toIsoString(data.createdAt),
                paidAt: toIsoString(data.paidAt),
            };
        });

        registrations.sort((a, b) => {
            const timeA = a.createdAt ? Date.parse(a.createdAt) : 0;
            const timeB = b.createdAt ? Date.parse(b.createdAt) : 0;
            return timeB - timeA;
        });

        let paidRegistrations = 0;
        let pendingRegistrations = 0;
        let totalPaidCents = 0;

        for (const reg of registrations) {
            if (reg.status === 'paid') {
                paidRegistrations += 1;
                totalPaidCents += reg.amountCents;
            } else {
                pendingRegistrations += 1;
            }
        }

        return res.json({
            registrations,
            summary: {
                totalRegistrations: registrations.length,
                paidRegistrations,
                pendingRegistrations,
                totalPaidCents,
                currency: CURRENCY,
            },
        });
    } catch (error) {
        console.error('Erro ao listar inscrições para o organizador:', error);
        return res.status(500).json({
            error: 'Não foi possível obter a lista de inscrições.',
        });
    }
});

module.exports = {
    organiserRouter: router,
    requireOrganiser,
};
