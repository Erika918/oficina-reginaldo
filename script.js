/**
 * Oficina Reginaldo — script principal
 *
 * Responsabilidades:
 * - Montar a mensagem do agendamento e abrir o WhatsApp com texto pré-preenchido.
 * - Manter um resumo opcional (localStorage) por tipo de serviço, apenas neste navegador,
 *   para o dono acompanhar tendências no computador da oficina, sem backend.
 * - Exportar esse resumo em CSV (separador `;`, UTF-8 com BOM para Excel em pt-BR).
 *
 * @see https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage
 */

(function () {
  'use strict';

  /** Número internacional do WhatsApp (DDI + DDD + número, sem símbolos). */
  const WHATSAPP_E164 = '5531992653340';

  /** Mapeamento do valor do campo `service` (select) para rótulo legível na mensagem. */
  const SERVICE_LABELS = Object.freeze({
    'troca-oleo': 'Troca de óleo',
    freios: 'Serviço de freios',
    suspensao: 'Suspensão e alinhamento',
    injecao: 'Injeção eletrônica',
  });

  /** Chave atual no localStorage para contagens por serviço. */
  const STORAGE_KEY_STATS = 'oficinaReginaldo.bookingCountsByService';

  /** Chave legada (nome antigo do projeto); migrada uma vez para `STORAGE_KEY_STATS`. */
  const LEGACY_STORAGE_KEY_STATS = 'oficinaRegis.bookingCountsByService';

  /**
   * Formata data yyyy-mm-dd para exibição em pt-BR (dd/mm/aaaa).
   * @param {string} isoDate
   * @returns {string}
   */
  function formatDateBR(isoDate) {
    if (!isoDate || typeof isoDate !== 'string') return '';
    const parts = isoDate.split('-');
    if (parts.length !== 3) return isoDate;
    const [y, m, d] = parts;
    return `${d}/${m}/${y}`;
  }

  /**
   * Lê o objeto de contagens persistido; retorna registro vazio se inválido ou inexistente.
   * @returns {Record<string, number>}
   */
  function readStats() {
    try {
      const legacyRaw = window.localStorage.getItem(LEGACY_STORAGE_KEY_STATS);
      const raw = window.localStorage.getItem(STORAGE_KEY_STATS);
      if (!raw && legacyRaw) {
        window.localStorage.setItem(STORAGE_KEY_STATS, legacyRaw);
        window.localStorage.removeItem(LEGACY_STORAGE_KEY_STATS);
      }
      const finalRaw = window.localStorage.getItem(STORAGE_KEY_STATS);
      if (!finalRaw) return {};
      const parsed = JSON.parse(finalRaw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  /**
   * Remove todas as chaves de estatísticas (atual e legada).
   */
  function clearAllStatsKeys() {
    try {
      window.localStorage.removeItem(STORAGE_KEY_STATS);
      window.localStorage.removeItem(LEGACY_STORAGE_KEY_STATS);
    } catch {
      /* ignore */
    }
  }

  /**
   * Escapa um campo para CSV (RFC 4180).
   * @param {string} value
   * @returns {string}
   */
  function escapeCsvField(value) {
    const s = String(value);
    if (/[",\n\r;]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  /**
   * Gera o conteúdo CSV do resumo (cabeçalho + linhas; separador `;` para Excel em locale pt-BR).
   * A data da exportação fica no nome do arquivo.
   * @param {Record<string, number>} stats
   * @returns {string}
   */
  function buildStatsCsvContent(stats) {
    const headerCols = ['codigo_servico', 'descricao', 'quantidade'].map(escapeCsvField).join(';');
    const rows = [headerCols];
    const entries = Object.entries(stats).filter(([, n]) => Number(n) > 0);
    entries.sort((a, b) => b[1] - a[1]);
    for (const [code, count] of entries) {
      const desc = SERVICE_LABELS[code] || code;
      rows.push([code, desc, String(count)].map(escapeCsvField).join(';'));
    }
    return rows.join('\r\n');
  }

  /**
   * Dispara o download de um arquivo de texto no navegador.
   * @param {string} filename
   * @param {string} content
   * @param {string} mime
   */
  function downloadTextFile(filename, content, mime) {
    const bom = '\uFEFF';
    const blob = new Blob([bom + content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  /**
   * Exporta o resumo local para CSV; aviso discreto se não houver dados.
   */
  function exportLocalStatsCsv() {
    const stats = readStats();
    const entries = Object.entries(stats).filter(([, n]) => Number(n) > 0);
    if (entries.length === 0) {
      window.alert('Não há dados para exportar neste dispositivo.');
      return;
    }
    const day = new Date().toISOString().slice(0, 10);
    const filename = `oficina-reginaldo-resumo-local-${day}.csv`;
    const csv = buildStatsCsvContent(stats);
    downloadTextFile(filename, csv, 'text/csv;charset=utf-8');
  }

  /**
   * Incrementa o contador do serviço após envio bem-sucedido do formulário.
   * @param {string} serviceValue
   */
  function incrementBookingStat(serviceValue) {
    const key = serviceValue || 'outro';
    const stats = readStats();
    stats[key] = (Number(stats[key]) || 0) + 1;
    try {
      window.localStorage.setItem(STORAGE_KEY_STATS, JSON.stringify(stats));
    } catch {
      /* quota excedida ou modo privado: ignora silenciosamente */
    }
  }

  /**
   * Atualiza a lista visual do painel “Resumo local”.
   */
  function renderLocalStatsPanel() {
    const listEl = document.getElementById('local-stats-list');
    if (!listEl) return;

    const stats = readStats();
    const entries = Object.entries(stats).filter(([, n]) => n > 0);
    listEl.innerHTML = '';

    if (entries.length === 0) {
      const li = document.createElement('li');
      li.textContent = 'Ainda não há registros neste dispositivo.';
      listEl.appendChild(li);
      return;
    }

    entries.sort((a, b) => b[1] - a[1]);
    for (const [svc, count] of entries) {
      const li = document.createElement('li');
      const label = SERVICE_LABELS[svc] || svc;
      li.textContent = `${label}: ${count} pedido(s)`;
      listEl.appendChild(li);
    }
  }

  /**
   * Exibe ou oculta a seção de estatísticas conforme o hash da URL.
   */
  function syncLocalStatsVisibility() {
    const section = document.getElementById('local-stats');
    if (!section) return;
    const show = window.location.hash === '#local-stats';
    section.hidden = !show;
    if (show) {
      renderLocalStatsPanel();
      section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  /**
   * Monta o texto completo enviado ao WhatsApp a partir do FormData.
   * @param {FormData} data
   * @returns {string}
   */
  function buildWhatsAppMessage(data) {
    const name = String(data.get('name') || '').trim();
    const isoDate = String(data.get('date') || '').trim();
    const carModel = String(data.get('car_model') || '').trim();
    const carYear = String(data.get('car_year') || '').trim();
    const service = data.get('service');
    const serviceValue = typeof service === 'string' ? service : '';
    const additional = String(data.get('additional') || '').trim();

    const serviceLabel = SERVICE_LABELS[serviceValue] || 'Serviço';
    const dateLabel = formatDateBR(isoDate) || isoDate || '(data a combinar)';

    const lines = [
      `Olá Reginaldo, meu nome é ${name}.`,
      `Gostaria de agendar: ${serviceLabel}.`,
      `Data preferida: ${dateLabel}.`,
      `Veículo: ${carModel}${carYear ? ` (${carYear})` : ''}.`,
    ];
    if (additional) {
      lines.push(`Detalhes: ${additional}`);
    }
    return lines.join('\n');
  }

  /**
   * Abre o WhatsApp Web/App com o texto codificado na query string.
   * @param {string} message
   */
  function openWhatsAppWithText(message) {
    const text = encodeURIComponent(message);
    const url = `https://wa.me/${WHATSAPP_E164}?text=${text}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('bookForm');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const data = new FormData(form);
        const service = data.get('service');
        const serviceValue = typeof service === 'string' ? service : '';

        const message = buildWhatsAppMessage(data);
        incrementBookingStat(serviceValue);
        renderLocalStatsPanel();
        openWhatsAppWithText(message);
      });
    }

    const exportBtn = document.getElementById('local-stats-export-csv');
    if (exportBtn) {
      exportBtn.addEventListener('click', () => {
        exportLocalStatsCsv();
      });
    }

    const resetBtn = document.getElementById('local-stats-reset');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        clearAllStatsKeys();
        renderLocalStatsPanel();
      });
    }

    window.addEventListener('hashchange', syncLocalStatsVisibility);
    syncLocalStatsVisibility();

    /**
     * Evento beforeinstallprompt: permite adiar o banner nativo até existir um botão “Instalar app”.
     * A referência fica na closure para uso futuro (ev.prompt()).
     */
    let deferredInstallPrompt = null;
    window.addEventListener('beforeinstallprompt', (ev) => {
      ev.preventDefault();
      deferredInstallPrompt = ev;
    });

    if ('serviceWorker' in navigator && /^https?:$/i.test(window.location.protocol)) {
      navigator.serviceWorker.register('service-worker.js').catch(() => {
        /* falha silenciosa se não houver SW ou caminho incorreto */
      });
    }
  });
})();
