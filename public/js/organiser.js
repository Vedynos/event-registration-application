/**
 * public/js/organiser.js
 * Script do painel protegido do organizador (server/views/organiser.html).
 * Carrega as inscrições e estatísticas financeiras a partir da API protegida,
 * renderiza a tabela com pesquisa/filtro por estado, exporta CSV e gere o logout.
 */
document.addEventListener('DOMContentLoaded', () => {
    const userLabel = document.getElementById('organiser-user');
    const logoutBtn = document.getElementById('logout-btn');
    const refreshBtn = document.getElementById('refresh-btn');
    const exportCsvBtn = document.getElementById('export-csv-btn');
    const searchInput = document.getElementById('search-input');
    const statusFilter = document.getElementById('status-filter');
    const feedback = document.getElementById('dashboard-feedback');
    const tbody = document.getElementById('registrations-tbody');

    const statTotal = document.getElementById('stat-total');
    const statPaid = document.getElementById('stat-paid');
    const statPending = document.getElementById('stat-pending');
    const statRevenue = document.getElementById('stat-revenue');

    let allRegistrations = [];

    // Formata um valor em cêntimos para moeda legível em português (ex.: 5000 -> "50,00 €")
    function formatCurrency(cents, currency = 'eur') {
        return new Intl.NumberFormat('pt-PT', {
            style: 'currency',
            currency: currency.toUpperCase(),
        }).format((cents || 0) / 100);
    }

    // Formata uma data ISO para data e hora locais (pt-PT) ou devolve "—" se ausente
    function formatDate(isoString) {
        if (!isoString) return '—';
        const date = new Date(isoString);
        if (Number.isNaN(date.getTime())) return '—';
        return new Intl.DateTimeFormat('pt-PT', {
            dateStyle: 'short',
            timeStyle: 'short',
        }).format(date);
    }

    // Apresenta uma mensagem de feedback/erro acima da tabela de inscrições
    function showFeedback(message, type) {
        feedback.textContent = message;
        feedback.className = `feedback-box ${type}`;
    }

    // Limpa e oculta a caixa de feedback do painel
    function hideFeedback() {
        feedback.textContent = '';
        feedback.className = 'feedback-box hidden';
    }

    // Filtra a lista de inscrições pelo texto pesquisado (nome/email) e pelo estado de pagamento
    function getFilteredRegistrations() {
        const query = searchInput.value.trim().toLowerCase();
        const selectedStatus = statusFilter.value;

        return allRegistrations.filter((reg) => {
            const matchesStatus =
                selectedStatus === 'all' ||
                (selectedStatus === 'paid' && reg.status === 'paid') ||
                (selectedStatus === 'pending' && reg.status !== 'paid');

            if (!matchesStatus) return false;

            if (!query) return true;

            return (
                reg.fullName.toLowerCase().includes(query) ||
                reg.email.toLowerCase().includes(query)
            );
        });
    }

    // Constrói as linhas da tabela HTML de forma segura (textContent) com os registos filtrados
    function renderTable() {
        const filtered = getFilteredRegistrations();
        tbody.textContent = '';

        if (filtered.length === 0) {
            const tr = document.createElement('tr');
            const td = document.createElement('td');
            td.colSpan = 5;
            td.className = 'empty-cell';
            td.textContent =
                allRegistrations.length === 0
                    ? 'Ainda não existem inscrições registadas.'
                    : 'Nenhuma inscrição corresponde aos filtros aplicados.';
            tr.appendChild(td);
            tbody.appendChild(tr);
            return;
        }

        for (const reg of filtered) {
            const tr = document.createElement('tr');

            const nameTd = document.createElement('td');
            nameTd.textContent = reg.fullName;

            const emailTd = document.createElement('td');
            emailTd.textContent = reg.email;

            const createdTd = document.createElement('td');
            createdTd.textContent = formatDate(reg.createdAt);

            const statusTd = document.createElement('td');
            const badge = document.createElement('span');
            const isPaid = reg.status === 'paid';
            badge.className = `status-badge ${isPaid ? 'badge-paid' : 'badge-pending'}`;
            badge.textContent = isPaid ? 'Pago' : 'Aguardando pagamento';
            statusTd.appendChild(badge);

            const paidAtTd = document.createElement('td');
            paidAtTd.textContent = isPaid ? formatDate(reg.paidAt) : '—';

            tr.append(nameTd, emailTd, createdTd, statusTd, paidAtTd);
            tbody.appendChild(tr);
        }
    }

    // Verifica a sessão ativa do organizador e exibe o nome de utilizador no cabeçalho
    async function loadSession() {
        try {
            const response = await fetch('/api/organiser/session');
            const data = await response.json();
            if (!data.authenticated) {
                window.location.href = '/organiser/login';
                return;
            }
            if (userLabel && data.username) {
                userLabel.textContent = `Sessão: ${data.username}`;
            }
        } catch (error) {
            console.error('Erro ao obter sessão:', error);
        }
    }

    // Obtém da API protegida todas as inscrições e atualiza os cartões de resumo e a tabela
    async function loadRegistrations() {
        hideFeedback();
        refreshBtn.disabled = true;

        try {
            const response = await fetch('/api/organiser/registrations');

            if (response.status === 401) {
                window.location.href = '/organiser/login';
                return;
            }

            const data = await response.json();

            if (!response.ok) {
                showFeedback(data.error || 'Erro ao carregar inscrições.', 'error');
                return;
            }

            allRegistrations = Array.isArray(data.registrations) ? data.registrations : [];

            const summary = data.summary || {};
            statTotal.textContent = String(summary.totalRegistrations ?? allRegistrations.length);
            statPaid.textContent = String(summary.paidRegistrations ?? 0);
            statPending.textContent = String(summary.pendingRegistrations ?? 0);
            statRevenue.textContent = formatCurrency(summary.totalPaidCents ?? 0, summary.currency || 'eur');

            renderTable();
        } catch (error) {
            console.error('Erro ao carregar inscrições:', error);
            showFeedback('Não foi possível contactar o servidor.', 'error');
        } finally {
            refreshBtn.disabled = false;
        }
    }

    // Escapa vírgulas, aspas e quebras de linha para gerar células CSV válidas
    function escapeCsv(value) {
        const str = String(value ?? '');
        if (str.includes(',') || str.includes('"') || str.includes('\n')) {
            return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
    }

    // Gera e transfere um ficheiro CSV (UTF-8 com BOM) com as inscrições atualmente filtradas
    function exportCsv() {
        const rows = getFilteredRegistrations();
        const headers = ['ID', 'Nome Completo', 'Email', 'Data de Registo', 'Estado', 'Data de Pagamento', 'Valor (EUR)'];

        const lines = [
            headers.map(escapeCsv).join(','),
            ...rows.map((reg) =>
                [
                    reg.id,
                    reg.fullName,
                    reg.email,
                    reg.createdAt || '',
                    reg.status === 'paid' ? 'Pago' : 'Pendente',
                    reg.paidAt || '',
                    reg.status === 'paid' ? ((reg.amountCents || 0) / 100).toFixed(2) : '0.00',
                ]
                    .map(escapeCsv)
                    .join(',')
            ),
        ];

        const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'inscricoes-superia-2027.csv';
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
    }

    if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
            try {
                await fetch('/api/organiser/logout', { method: 'POST' });
            } finally {
                window.location.href = '/organiser/login';
            }
        });
    }

    if (refreshBtn) refreshBtn.addEventListener('click', loadRegistrations);
    if (exportCsvBtn) exportCsvBtn.addEventListener('click', exportCsv);
    if (searchInput) searchInput.addEventListener('input', renderTable);
    if (statusFilter) statusFilter.addEventListener('change', renderTable);

    loadSession();
    loadRegistrations();
});
