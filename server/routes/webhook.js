/**
 * server/routes/webhook.js
 * Rota POST /api/webhook que recebe eventos assinados diretamente do Stripe
 * (ex.: checkout.session.completed) para confirmar pagamentos no servidor.
 */
const { getStripeClient, markRegistrationPaid } = require('../services/payments');

/**
 * Handler do webhook do Stripe (POST /api/webhook).
 * Deve ser montado com express.raw({ type: 'application/json' }) ANTES de express.json().
 */
async function stripeWebhookHandler(req, res) {
    const signature = req.headers['stripe-signature'];
    const webhookSecret = process.env.PAYMENT_WEBHOOK_SECRET;

    if (!webhookSecret || webhookSecret.startsWith('whsec_your_')) {
        console.error('PAYMENT_WEBHOOK_SECRET não está configurado no .env.');
        return res.status(500).json({ error: 'Webhook do Stripe não configurado no servidor.' });
    }

    if (!signature) {
        return res.status(400).json({ error: 'Cabeçalho stripe-signature em falta.' });
    }

    let event;
    try {
        const stripe = getStripeClient();
        event = stripe.webhooks.constructEvent(req.body, signature, webhookSecret);
    } catch (err) {
        console.error('Assinatura do webhook inválida:', err.message);
        return res.status(400).json({ error: 'Assinatura do webhook inválida.' });
    }

    try {
        if (event.type === 'checkout.session.completed') {
            const session = event.data.object;

            if (session.payment_status === 'paid') {
                const result = await markRegistrationPaid({
                    registrationId: session.metadata?.registrationId || null,
                    stripeSessionId: session.id,
                    amountTotal: session.amount_total,
                    currency: session.currency,
                });

                return res.status(200).json({
                    received: true,
                    result: result.status,
                });
            }
        }

        return res.status(200).json({ received: true, ignored: event.type });
    } catch (error) {
        console.error('Erro ao processar evento do webhook Stripe:', error);
        return res.status(500).json({ error: 'Erro interno ao processar webhook.' });
    }
}

module.exports = {
    stripeWebhookHandler,
};
