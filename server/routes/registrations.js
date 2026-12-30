/**
 * server/routes/registrations.js
 * Rotas públicas de inscrição e pagamento (/api/register, /api/payments/resume e
 * /api/payments/verify). Valida dados no servidor, impede emails duplicados no
 * Firestore, inicia/retoma o Stripe Checkout e verifica pagamentos confirmados.
 */
const express = require('express');
const { admin, db } = require('../db');
const {
    MAX_PARTICIPANTS,
    TICKET_AMOUNT_CENTS,
    CURRENCY,
    createCheckoutSession,
    verifyCheckoutSession,
} = require('../services/payments');

const router = express.Router();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// POST /api/register — Valida nome/email, evita duplicados via transação, grava no Firestore e abre Stripe Checkout
router.post('/register', async (req, res) => {
    let createdDocRef = null;

    try {
        const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
        const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';

        if (!name) {
            return res.status(400).json({ error: 'Por favor, introduza o seu nome completo.' });
        }

        if (!email || !EMAIL_REGEX.test(email)) {
            return res.status(400).json({ error: 'O formato do email é inválido.' });
        }

        const registrationsRef = db.collection('registrations');

        // Verificar duplicação de email e limite de lugares de forma atómica
        const txResult = await db.runTransaction(async (tx) => {
            const duplicateQuery = registrationsRef.where('email', '==', email).limit(1);
            const duplicateSnapshot = await tx.get(duplicateQuery);

            if (!duplicateSnapshot.empty) {
                const existingData = duplicateSnapshot.docs[0].data();
                if (existingData.status === 'paid') {
                    return {
                        errorStatus: 409,
                        errorMessage: 'Já existe uma inscrição paga com este endereço de email.',
                        pendingPayment: false,
                    };
                }

                return {
                    errorStatus: 409,
                    errorMessage:
                        'Já existe uma inscrição pendente com este email (pagamento ainda não concluído). Não será criado um novo registo — pode retomar o pagamento abaixo.',
                    pendingPayment: true,
                };
            }

            const activeQuery = registrationsRef.where('status', 'in', ['pending', 'paid']);
            const activeSnapshot = await tx.get(activeQuery);

            if (activeSnapshot.size >= MAX_PARTICIPANTS) {
                return {
                    errorStatus: 409,
                    errorMessage: 'O limite de 150 participantes foi atingido.',
                    pendingPayment: false,
                };
            }

            const newDocRef = registrationsRef.doc();
            tx.set(newDocRef, {
                fullName: name,
                email,
                status: 'pending',
                stripeSessionId: null,
                amountCents: TICKET_AMOUNT_CENTS,
                currency: CURRENCY,
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
                paidAt: null,
            });

            return { docRef: newDocRef };
        });

        if (txResult.errorStatus) {
            return res.status(txResult.errorStatus).json({
                error: txResult.errorMessage,
                pendingPayment: Boolean(txResult.pendingPayment),
            });
        }

        createdDocRef = txResult.docRef;

        const origin = `${req.protocol}://${req.get('host')}`;
        const session = await createCheckoutSession({
            registrationId: createdDocRef.id,
            email,
            origin,
        });

        await createdDocRef.update({
            stripeSessionId: session.id,
        });

        return res.status(201).json({
            registrationId: createdDocRef.id,
            checkoutUrl: session.url,
        });
    } catch (error) {
        // Se a sessão do Stripe falhar após criar o documento, remove o registo órfão
        if (createdDocRef) {
            try {
                await createdDocRef.delete();
            } catch (cleanupError) {
                console.error('Erro ao limpar registo após falha no Stripe:', cleanupError);
            }
        }

        console.error('Erro em POST /api/register:', error);
        return res.status(500).json({
            error: 'Não foi possível iniciar o registo ou o pagamento.',
        });
    }
});

// Retomar o pagamento de uma inscrição já existente e ainda pendente (sem duplicar registo)
router.post('/payments/resume', async (req, res) => {
    try {
        const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';

        if (!email || !EMAIL_REGEX.test(email)) {
            return res.status(400).json({ error: 'O formato do email é inválido.' });
        }

        const registrationsRef = db.collection('registrations');
        const snapshot = await registrationsRef.where('email', '==', email).limit(1).get();

        if (snapshot.empty) {
            return res.status(404).json({
                error: 'Não foi encontrada nenhuma inscrição para este email.',
            });
        }

        const doc = snapshot.docs[0];
        const data = doc.data();

        if (data.status === 'paid') {
            return res.status(409).json({
                error: 'Esta inscrição já se encontra paga.',
            });
        }

        const origin = `${req.protocol}://${req.get('host')}`;
        const session = await createCheckoutSession({
            registrationId: doc.id,
            email: data.email,
            origin,
        });

        await doc.ref.update({
            stripeSessionId: session.id,
        });

        return res.status(200).json({
            registrationId: doc.id,
            checkoutUrl: session.url,
        });
    } catch (error) {
        console.error('Erro em POST /api/payments/resume:', error);
        return res.status(500).json({
            error: 'Não foi possível retomar o pagamento no Stripe.',
        });
    }
});

// GET /api/payments/verify — Confirma no servidor junto da API do Stripe se a sessão foi paga
router.get('/payments/verify', async (req, res) => {
    try {
        const sessionId = typeof req.query.session_id === 'string' ? req.query.session_id.trim() : '';

        if (!sessionId) {
            return res.status(400).json({
                ok: false,
                error: 'Identificador da sessão de pagamento em falta.',
            });
        }

        const result = await verifyCheckoutSession(sessionId);

        if (!result.ok) {
            const statusCode = result.status === 'invalid_session' ? 400 : 402;
            return res.status(statusCode).json({
                ok: false,
                status: result.status,
                error: 'O pagamento ainda não foi confirmado pelo Stripe.',
            });
        }

        return res.json({
            ok: true,
            status: result.status,
            registrationId: result.registrationId,
            fullName: result.fullName,
            email: result.email,
        });
    } catch (error) {
        console.error('Erro em GET /api/payments/verify:', error);
        return res.status(400).json({
            ok: false,
            error: 'Não foi possível verificar o pagamento junto do Stripe.',
        });
    }
});

module.exports = router;
