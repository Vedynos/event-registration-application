/**
 * public/js/app.js
 * Script principal da página do evento (index.html).
 * Controla o modal de inscrição, a validação no cliente, a retoma de pagamentos
 * pendentes, o pop-up de confirmação após retorno do Stripe e o indicador de
 * sessão ativa quando o organizador está autenticado.
 */
document.addEventListener('DOMContentLoaded', () => {
    const registerButton = document.getElementById('btn-register');
    const modal = document.getElementById('register-modal');
    const closeModalBtn = document.getElementById('close-modal');

    const form = document.getElementById('register-form');
    const nameInput = document.getElementById('name');
    const emailInput = document.getElementById('email');
    const nameError = document.getElementById('name-error');
    const emailError = document.getElementById('email-error');
    const feedbackBox = document.getElementById('form-feedback');
    const submitBtn = document.getElementById('submit-btn');
    const resumePaymentBtn = document.getElementById('resume-payment-btn');

    const paymentBanner = document.getElementById('payment-banner');
    const paymentBannerText = document.getElementById('payment-banner-text');
    const closeBannerBtn = document.getElementById('close-banner');

    const confirmationModal = document.getElementById('confirmation-modal');
    const closeConfirmationBtn = document.getElementById('close-confirmation-modal');
    const confirmOkBtn = document.getElementById('confirm-ok-btn');
    const confirmNameEl = document.getElementById('confirm-name');
    const confirmEmailEl = document.getElementById('confirm-email');
    const confirmRefEl = document.getElementById('confirm-ref');

    const adminSessionBadge = document.getElementById('admin-session-badge');
    const headerAdminName = document.getElementById('header-admin-name');
    const organiserNavLink = document.getElementById('organiser-nav-link');
    const headerLogoutBtn = document.getElementById('header-logout-btn');

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    // Atualiza o cabeçalho para mostrar ou esconder o badge de admin e o botão de logout
    function updateOrganiserHeader(authenticated, username) {
        if (!adminSessionBadge || !headerLogoutBtn || !organiserNavLink) return;

        if (authenticated) {
            if (headerAdminName) headerAdminName.textContent = username || 'admin';
            adminSessionBadge.classList.remove('hidden');
            headerLogoutBtn.classList.remove('hidden');
            organiserNavLink.textContent = 'Painel do Organizador';
        } else {
            adminSessionBadge.classList.add('hidden');
            headerLogoutBtn.classList.add('hidden');
            organiserNavLink.textContent = 'Área do Organizador';
        }
    }

    // Consulta o servidor para verificar se o utilizador já tem sessão ativa como organizador
    async function checkOrganiserSession() {
        try {
            const response = await fetch('/api/organiser/session');
            if (!response.ok) return;
            const data = await response.json();
            updateOrganiserHeader(Boolean(data.authenticated), data.username);
        } catch (error) {
            console.error('Erro ao verificar sessão do organizador:', error);
        }
    }

    if (headerLogoutBtn) {
        headerLogoutBtn.addEventListener('click', async () => {
            headerLogoutBtn.disabled = true;
            try {
                await fetch('/api/organiser/logout', { method: 'POST' });
                updateOrganiserHeader(false, null);
                showPaymentBanner('Sessão de organizador terminada com sucesso.', 'info');
            } catch (error) {
                console.error('Erro ao terminar sessão:', error);
            } finally {
                headerLogoutBtn.disabled = false;
            }
        });
    }

    checkOrganiserSession();

    // Mostra uma barra de aviso/estado no topo da página (cancelamento, erro ou informação)
    function showPaymentBanner(message, type) {
        if (!paymentBanner || !paymentBannerText) return;
        paymentBannerText.textContent = message;
        paymentBanner.className = `payment-banner ${type}`;
    }

    // Esconde a barra de aviso de pagamento
    function hidePaymentBanner() {
        if (!paymentBanner) return;
        paymentBanner.className = 'payment-banner hidden';
    }

    // Preenche e abre o pop-up de confirmação após o servidor verificar o pagamento no Stripe
    function openConfirmationModal({ fullName, email, registrationId }) {
        if (!confirmationModal) return;
        if (confirmNameEl) confirmNameEl.textContent = fullName || 'Participante';
        if (confirmEmailEl) confirmEmailEl.textContent = email || '—';
        if (confirmRefEl) confirmRefEl.textContent = registrationId || '—';
        hidePaymentBanner();
        confirmationModal.showModal();
    }

    if (closeBannerBtn && paymentBanner) {
        closeBannerBtn.addEventListener('click', hidePaymentBanner);
    }

    if (closeConfirmationBtn && confirmationModal) {
        closeConfirmationBtn.addEventListener('click', () => confirmationModal.close());
    }

    if (confirmOkBtn && confirmationModal) {
        confirmOkBtn.addEventListener('click', () => confirmationModal.close());
    }

    if (confirmationModal) {
        confirmationModal.addEventListener('click', (event) => {
            if (event.target === confirmationModal) {
                confirmationModal.close();
            }
        });
    }

    // Lê ?payment=success ou ?payment=cancelled ao regressar do Stripe e pede confirmação ao servidor
    async function handlePaymentReturn() {
        const params = new URLSearchParams(window.location.search);
        const paymentState = params.get('payment');
        const sessionId = params.get('session_id');

        if (!paymentState) return;

        if (paymentState === 'cancelled') {
            showPaymentBanner(
                'Pagamento cancelado. A sua inscrição ficou registada como pendente (não paga). Pode retomar o pagamento clicando em "Inscrever-me Agora" com o mesmo email.',
                'warning'
            );
            return;
        }

        if (paymentState === 'success') {
            if (!sessionId) {
                showPaymentBanner(
                    'Não foi possível confirmar o pagamento: identificador da sessão em falta.',
                    'error'
                );
                return;
            }

            showPaymentBanner('A confirmar o pagamento junto do Stripe...', 'info');

            try {
                const response = await fetch(
                    `/api/payments/verify?session_id=${encodeURIComponent(sessionId)}`
                );
                const data = await response.json();

                if (response.ok && data.ok) {
                    openConfirmationModal({
                        fullName: data.fullName,
                        email: data.email,
                        registrationId: data.registrationId,
                    });
                } else {
                    showPaymentBanner(
                        data.error || 'O pagamento ainda não foi confirmado pelo servidor.',
                        'warning'
                    );
                }
            } catch (error) {
                console.error('Erro ao verificar pagamento:', error);
                showPaymentBanner(
                    'Não foi possível contactar o servidor para confirmar o pagamento.',
                    'error'
                );
            }
        }
    }

    handlePaymentReturn();

    let pendingResumeEmail = null;

    // Esconde e repõe o estado do botão "Retomar Pagamento" no modal
    function hideResumeButton() {
        pendingResumeEmail = null;
        if (resumePaymentBtn) {
            resumePaymentBtn.classList.add('hidden');
            resumePaymentBtn.disabled = false;
            resumePaymentBtn.textContent = 'Retomar Pagamento (50,00 €)';
        }
    }

    // Limpa mensagens de erro, estilos inválidos e estado de retoma do formulário
    function clearErrors() {
        nameError.textContent = '';
        emailError.textContent = '';
        nameInput.classList.remove('input-invalid');
        emailInput.classList.remove('input-invalid');
        feedbackBox.className = 'feedback-box hidden';
        feedbackBox.textContent = '';
        hideResumeButton();
    }

    if (emailInput) {
        emailInput.addEventListener('input', () => {
            if (pendingResumeEmail && emailInput.value.trim().toLowerCase() !== pendingResumeEmail) {
                hideResumeButton();
            }
        });
    }

    if (resumePaymentBtn) {
        resumePaymentBtn.addEventListener('click', async () => {
            const email = pendingResumeEmail || emailInput.value.trim().toLowerCase();
            if (!email) return;

            resumePaymentBtn.disabled = true;
            resumePaymentBtn.textContent = 'A redirecionar para o Stripe...';

            try {
                const response = await fetch('/api/payments/resume', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email }),
                });

                const data = await response.json();

                if (!response.ok) {
                    showFeedback(data.error || 'Não foi possível retomar o pagamento.', 'error');
                    hideResumeButton();
                    return;
                }

                if (data.checkoutUrl) {
                    window.location.href = data.checkoutUrl;
                    return;
                }
            } catch (error) {
                console.error('Erro ao retomar pagamento:', error);
                showFeedback('Não foi possível ligar ao servidor para retomar o pagamento.', 'error');
            } finally {
                resumePaymentBtn.disabled = false;
                resumePaymentBtn.textContent = 'Retomar Pagamento (50,00 €)';
            }
        });
    }

    // Apresenta uma mensagem de feedback (erro, aviso ou sucesso) dentro do modal de inscrição
    function showFeedback(message, type) {
        feedbackBox.textContent = message;
        feedbackBox.className = `feedback-box ${type}`;
    }

    // Abrir modal e bloquear o fundo
    if (registerButton && modal) {
        registerButton.addEventListener('click', () => {
            clearErrors();
            modal.showModal();
        });
    }

    // Fechar no botão "X"
    if (closeModalBtn) {
        closeModalBtn.addEventListener('click', () => {
            modal.close();
        });
    }

    // Fechar ao clicar fora da janela (no fundo escuro)
    if (modal) {
        modal.addEventListener('click', (event) => {
            if (event.target === modal) {
                modal.close();
            }
        });
    }

    // Validação e envio do formulário
    if (form) {
        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            clearErrors();

            const name = nameInput.value.trim();
            const email = emailInput.value.trim();
            let isValid = true;

            if (!name) {
                nameError.textContent = 'Por favor, introduza o seu nome completo.';
                nameInput.classList.add('input-invalid');
                isValid = false;
            }

            if (!email) {
                emailError.textContent = 'Por favor, introduza o seu endereço de email.';
                emailInput.classList.add('input-invalid');
                isValid = false;
            } else if (!emailRegex.test(email)) {
                emailError.textContent = 'O formato do email é inválido (ex: nome@dominio.pt).';
                emailInput.classList.add('input-invalid');
                isValid = false;
            }

            if (!isValid) return;

            submitBtn.disabled = true;
            submitBtn.textContent = 'A processar...';

            try {
                const response = await fetch('/api/register', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name, email })
                });

                const data = await response.json();

                if (!response.ok) {
                    if (response.status === 409 && data.pendingPayment) {
                        showFeedback(data.error, 'warning');
                        pendingResumeEmail = email.toLowerCase();
                        if (resumePaymentBtn) {
                            resumePaymentBtn.classList.remove('hidden');
                        }
                    } else {
                        showFeedback(data.error || 'Erro ao efetuar o registo.', 'error');
                    }
                    return;
                }

                if (data.checkoutUrl) {
                    window.location.href = data.checkoutUrl;
                    return;
                }

                showFeedback('Registo guardado com sucesso!', 'success');
                form.reset();

            } catch (error) {
                console.error('Erro de ligação:', error);
                showFeedback('Não foi possível ligar ao servidor. Verifica se o backend está a correr.', 'error');
            } finally {
                submitBtn.disabled = false;
                submitBtn.textContent = 'Registar e Avançar para Pagamento';
            }
        });
    }
});
