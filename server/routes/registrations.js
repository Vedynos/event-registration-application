const express = require('express');
const Stripe = require('stripe');
const { admin, db } = require('../db');

const router = express.Router();

const MAX_PARTICIPANTS = 150;
const TICKET_AMOUNT_CENTS = 5000; // 50,00 EUR
const CURRENCY = 'eur';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getStripeClient() {
    const secretKey = process.env.PAYMENT_SECRET_KEY;
    if (!secretKey || secretKey.startsWith('sk_test_your_')) {
        throw new Error('PAYMENT_SECRET_KEY do Stripe (sandbox) não está configurada no .env.');
    }
    return new Stripe(secretKey);
}

router.post('/register', async (req, res) => {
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

        const activeSnapshot = await registrationsRef
            .where('status', 'in', ['pending', 'paid'])
            .get();

        if (activeSnapshot.size >= MAX_PARTICIPANTS) {
            return res.status(409).json({
                error: 'O limite de 150 participantes foi atingido.',
            });
        }

        const stripe = getStripeClient();
        const origin = `${req.protocol}://${req.get('host')}`;

        const docRef = await registrationsRef.add({
            fullName: name,
            email,
            status: 'pending',
            stripeSessionId: null,
            amountCents: TICKET_AMOUNT_CENTS,
            currency: CURRENCY,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            paidAt: null,
        });

        const session = await stripe.checkout.sessions.create({
            mode: 'payment',
            customer_email: email,
            line_items: [
                {
                    price_data: {
                        currency: CURRENCY,
                        product_data: {
                            name: 'Conferência SuperIA 2027 — Inscrição',
                            description: 'Taxa de participação (ambiente de teste)',
                        },
                        unit_amount: TICKET_AMOUNT_CENTS,
                    },
                    quantity: 1,
                },
            ],
            metadata: {
                registrationId: docRef.id,
            },
            success_url: `${origin}/?payment=success&session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${origin}/?payment=cancelled`,
        });

        await docRef.update({
            stripeSessionId: session.id,
        });

        return res.status(201).json({
            checkoutUrl: session.url,
        });
    } catch (error) {
        console.error('Erro em POST /api/register:', error);
        return res.status(500).json({
            error: 'Não foi possível iniciar o registo ou o pagamento.',
        });
    }
});

module.exports = router;
