/**
 * public/js/login.js
 * Script da página de login do organizador (login.html).
 * Valida os campos do formulário, envia as credenciais para POST /api/organiser/login
 * e redireciona para o painel protegido /organiser em caso de sucesso.
 */
document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('login-form');
    const usernameInput = document.getElementById('username');
    const passwordInput = document.getElementById('password');
    const feedback = document.getElementById('login-feedback');
    const submitBtn = document.getElementById('login-btn');

    // Mostra mensagens de erro ou estado no formulário de login
    function showFeedback(message, type) {
        feedback.textContent = message;
        feedback.className = `feedback-box ${type}`;
    }

    if (!form) return;

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        feedback.className = 'feedback-box hidden';
        feedback.textContent = '';

        const username = usernameInput.value.trim();
        const password = passwordInput.value;

        if (!username || !password) {
            showFeedback('Por favor, preencha o utilizador e a palavra-passe.', 'error');
            return;
        }

        submitBtn.disabled = true;
        submitBtn.textContent = 'A autenticar...';

        try {
            const response = await fetch('/api/organiser/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password }),
            });

            const data = await response.json();

            if (!response.ok) {
                showFeedback(data.error || 'Credenciais inválidas.', 'error');
                return;
            }

            window.location.href = '/organiser';
        } catch (error) {
            console.error('Erro no login:', error);
            showFeedback('Não foi possível contactar o servidor.', 'error');
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Entrar';
        }
    });
});
