/**
 * server/services/payments.js
 * Serviço central de integração com o Stripe (ambiente Sandbox/Teste):
 * cria sessões Stripe Checkout com preço definido no servidor, verifica o estado
 * dos pagamentos junto da API do Stripe e atualiza o Firestore de forma idempotente.
 */
const Stripe = require('stripe');
const { admin, db } = require('../db');

const MAX_PARTICIPANTS = 150;
const TICKET_AMOUNT_CENTS = 5000; // 50,00 EUR
const CURRENCY = 'eur';

// Instancia e devolve o cliente Stripe com a chave secreta de teste do .env
function getStripeClient() {
    const secretKey = process.env.PAYMENT_SECRET_KEY;
    if (!secretKey || secretKey.startsWith('sk_test_your_')) {
        throw new Error('PAYMENT_SECRET_KEY do Stripe (sandbox) não está configurada no .env.');
    }
    return new Stripe(secretKey);
}

// Cria uma sessão Stripe Checkout (50,00 EUR) associada ao ID de uma inscrição existente
async function createCheckoutSession({ registrationId, email, origin }) {
    const stripe = getStripeClient();
    return stripe.checkout.sessions.create({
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
            registrationId,
        },
        success_url: `${origin}/?payment=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/?payment=cancelled`,
    });
}

/**
 * Marca uma inscrição como paga de forma idempotente usando uma transação Firestore.
 * Processar a mesma confirmação mais do que uma vez não duplica o registo nem o valor.
 */
async function markRegistrationPaid({ registrationId, stripeSessionId, amountTotal, currency }) {
    if (typeof amountTotal === 'number' && amountTotal !== TICKET_AMOUNT_CENTS) {
        return { ok: false, status: 'amount_mismatch' };
    }

    if (currency && currency.toLowerCase() !== CURRENCY) {
        return { ok: false, status: 'currency_mismatch' };
    }

    const registrationsRef = db.collection('registrations');
    let targetRef = null;

    if (registrationId) {
        targetRef = registrationsRef.doc(registrationId);
    } else if (stripeSessionId) {
        const snap = await registrationsRef
            .where('stripeSessionId', '==', stripeSessionId)
            .limit(1)
            .get();
        if (!snap.empty) {
            targetRef = snap.docs[0].ref;
        }
    }

    if (!targetRef) {
        return { ok: false, status: 'not_found' };
    }

    return db.runTransaction(async (tx) => {
        const docSnap = await tx.get(targetRef);
        if (!docSnap.exists) {
            return { ok: false, status: 'not_found' };
        }

        const data = docSnap.data();

        if (
            data.stripeSessionId &&
            stripeSessionId &&
            data.stripeSessionId !== stripeSessionId
        ) {
            return { ok: false, status: 'session_mismatch' };
        }

        if (data.status === 'paid') {
            return {
                ok: true,
                status: 'already_paid',
                registrationId: docSnap.id,
                fullName: data.fullName,
                email: data.email,
            };
        }

        tx.update(targetRef, {
            status: 'paid',
            stripeSessionId: stripeSessionId || data.stripeSessionId || null,
            paidAt: admin.firestore.FieldValue.serverTimestamp(),
        });

        return {
            ok: true,
            status: 'paid',
            registrationId: docSnap.id,
            fullName: data.fullName,
            email: data.email,
        };
    });
}

/**
 * Consulta diretamente a API do Stripe no servidor para confirmar o pagamento de uma sessão.
 */
async function verifyCheckoutSession(sessionId) {
    if (!sessionId || typeof sessionId !== 'string' || !sessionId.startsWith('cs_')) {
        return { ok: false, status: 'invalid_session' };
    }

    const stripe = getStripeClient();
    const session = await stripe.checkout.sessions.retrieve(sessionId);

    if (session.payment_status !== 'paid') {
        return {
            ok: false,
            status: 'unpaid',
            paymentStatus: session.payment_status,
        };
    }

    return markRegistrationPaid({
        registrationId: session.metadata?.registrationId || null,
        stripeSessionId: session.id,
        amountTotal: session.amount_total,
        currency: session.currency,
    });
}

module.exports = {
    MAX_PARTICIPANTS,
    TICKET_AMOUNT_CENTS,
    CURRENCY,
    getStripeClient,
    createCheckoutSession,
    markRegistrationPaid,
    verifyCheckoutSession,
};
