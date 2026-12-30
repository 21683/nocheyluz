const Filters = {
  STORAGE_KEY: 'nocheyluz_custom_filters_v1',

  defaultExclude: [
    'Camino', 'Calle', 'Vereda', 'Urbanización', 'Bezana', 'Haza',
    'Sierra', 'Arroyo', 'Polígono', 'Avenida', 'Plaza', 'Barriada',
    'Parcela', 'Carretera', 'Sendero', 'Cañada', 'Colada'
  ],

  defaultInclude: [
    'Iglesia', 'Ermita', 'Cortijo', 'Hacienda', 'Ruinas', 'Castillo',
    'Torre', 'Monasterio', 'Convento', 'Estación', 'Vehículo',
    'Fábrica', 'Molino', 'Puente', 'Acueducto', 'Atalaya'
  ],

  state: {
    exclude: [], // { term: string, checked: boolean }
    include: []  // { term: string, checked: boolean }
  },

  init() {
    this.loadState();
    this.render();
    this.bindEvents();
  },

  loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(this.STORAGE_KEY));
      if (saved && saved.exclude && saved.include) {
        this.state = saved;
        return;
      }
    } catch (e) {}

    // Por defecto: EXCLUIR todos marcados (true), INCLUIR todos desmarcados (false)
    this.state.exclude = this.defaultExclude.map(t => ({ term: t, checked: true }));
    this.state.include = this.defaultInclude.map(t => ({ term: t, checked: false }));
    this.saveState();
  },

  saveState() {
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.state));
  },

  bindEvents() {
    const btnOpen = document.getElementById('btn-open-filters');
    const btnClose = document.getElementById('btn-close-filters');
    const btnApply = document.getElementById('btn-apply-filters');
    const btnAddEx = document.getElementById('btn-add-exclude');
    const btnAddIn = document.getElementById('btn-add-include');

    if (btnOpen) {
      btnOpen.addEventListener('click', () => UI.showScreen('screen-filters'));
    }
    if (btnClose) {
      btnClose.addEventListener('click', () => UI.showScreen('screen-map'));
    }
    if (btnApply) {
      btnApply.addEventListener('click', () => {
        UI.showScreen('screen-map');
        if (UI.allHitos && UI.allHitos.length > 0) {
          UI.applyLiveFilters();
        }
      });
    }

    if (btnAddEx) {
      btnAddEx.addEventListener('click', () => this.promptNewTerm('exclude'));
    }
    if (btnAddIn) {
      btnAddIn.addEventListener('click', () => this.promptNewTerm('include'));
    }
  },

  promptNewTerm(type) {
    const label = type === 'exclude' ? 'EXCLUIR (que no salga)' : 'INCLUIR (que sí salga)';
    const word = prompt(`Escribe el término nuevo para ${label}:`);
    if (!word || word.trim().length < 2) return;

    const clean = word.trim();
    const list = this.state[type];
    if (!list.some(item => item.term.toLowerCase() === clean.toLowerCase())) {
      list.push({ term: clean, checked: true });
      this.saveState();
      this.render();
    }
  },

  render() {
    this.renderGroup('exclude-chips-box', 'exclude');
    this.renderGroup('include-chips-box', 'include');
  },

  renderGroup(containerId, type) {
    const box = document.getElementById(containerId);
    if (!box) return;
    box.innerHTML = '';

    this.state[type].forEach((item, idx) => {
      const label = document.createElement('label');
      label.className = 'filter-check-item' + (item.checked ? ' checked' : '');

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = item.checked;
      cb.addEventListener('change', () => {
        this.state[type][idx].checked = cb.checked;
        label.classList.toggle('checked', cb.checked);
        this.saveState();
      });

      const span = document.createElement('span');
      span.textContent = item.term;

      label.appendChild(cb);
      label.appendChild(span);
      box.appendChild(label);
    });
  },

  filterList(hitos) {
    const activeExcludes = this.state.exclude
      .filter(i => i.checked)
      .map(i => i.term.toLowerCase());

    const activeIncludes = this.state.include
      .filter(i => i.checked)
      .map(i => i.term.toLowerCase());

    return hitos.filter(hito => {
      // Nunca filtrar los aportes propios de la comunidad
      if (hito.category === 'community') return true;

      const text = `${hito.name} ${hito.label} ${hito.description}`.toLowerCase();

      // 1. Si contiene alguna palabra marcada en EXCLUIR -> fuera
      if (activeExcludes.some(word => text.includes(word))) {
        return false;
      }

      // 2. Si hay alguna palabra marcada en INCLUIR -> debe cumplir al menos una
      if (activeIncludes.length > 0) {
        return activeIncludes.some(word => text.includes(word));
      }

      return true;
    });
  }
};
