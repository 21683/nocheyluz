const Filters = {
  STORAGE_KEY: 'nocheyluz_criteria_v7',

  // Diccionario: término visible en español -> palabras y etiquetas internas del mapa (OSM / IGN)
  synonyms: {
    'acueducto': ['acueducto', 'aqueduct'],
    'alcázar': ['alcázar', 'alcazar', 'castle', 'fort'],
    'castillo': ['castillo', 'alcázar', 'castle', 'fort'],
    'comunidad': ['community'],
    'convento': ['convento', 'monasterio', 'monastery', 'frailes', 'monjes'],
    'cortijo': ['cortijo', 'hacienda', 'caserío', 'manor', 'farmyard'],
    'ermita': ['ermita', 'santuario', 'chapel'],
    'estación': ['estación', 'estacion', 'station', 'railway'],
    'fábrica': ['fábrica', 'fabrica', 'industrial', 'warehouse'],
    'fortaleza': ['fortaleza', 'fort', 'castle'],
    'hacienda': ['hacienda', 'cortijo', 'manor'],
    'iglesia': ['iglesia', 'church', 'chapel', 'place_of_worship'],
    'molino': ['molino', 'windmill', 'watermill'],
    'monasterio': ['monasterio', 'convento', 'monastery', 'frailes', 'monjes'],
    'monumento': ['monumento', 'monument', 'historic'],
    'puente': ['puente', 'bridge'],
    'ruinas': ['ruina', 'ruins', 'abandonad', 'abandoned', 'disused'],
    'santuario': ['santuario', 'ermita', 'chapel'],
    'torre': ['torre', 'atalaya', 'tower'],
    'vehículo': ['vehículo', 'vehiculo', 'vehicle', 'wreck', 'pecio', 'locomotive', 'aircraft', 'scrapyard']
  },

  defaultCriteria: [
    'Acueducto', 'Alcázar', 'Alameda', 'Arroyo', 'Autovía', 'Avenida',
    'Barriada', 'Bezana', 'Bodega', 'Calle', 'Camino', 'Cañada',
    'Carretera', 'Castillo', 'Cerro', 'Colada', 'Comunidad', 'Convento',
    'Cortijo', 'Ermita', 'Estación', 'Estación de servicio', 'Fábrica',
    'Ferrocarril', 'FFCC', 'Fortaleza', 'Gasolinera', 'Hacienda',
    'Haza', 'Hotel', 'Iglesia', 'Molino', 'Monasterio', 'Monumento',
    'Parcela', 'Plaza', 'Polígono', 'Puente', 'Restaurante', 'Ruinas',
    'Salón', 'Santuario', 'Sendero', 'Sierra', 'Telégrafo', 'Torre',
    'Torrecilla', 'Torrelaguna', 'Urbanización', 'Vehículo', 'Vereda'
  ],

  state: [],

  init() {
    this.loadState();
    this.render();
    this.bindEvents();
  },

  loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(this.STORAGE_KEY));
      if (Array.isArray(saved) && saved.length > 0) {
        this.state = saved.sort((a, b) => a.term.localeCompare(b.term, 'es'));
        return;
      }
    } catch (e) {}

    this.state = [...this.defaultCriteria]
      .sort((a, b) => a.localeCompare(b, 'es'))
      .map(t => ({ term: t, checked: false }));
    this.saveState();
  },

  saveState() {
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.state));
  },

  bindEvents() {
    const btnOpen = document.getElementById('btn-open-filters');
    const btnClose = document.getElementById('btn-close-filters');
    const btnApply = document.getElementById('btn-apply-filters');
    const btnAdd = document.getElementById('btn-add-criterion');
    const btnClear = document.getElementById('btn-clear-criteria');

    if (btnOpen) btnOpen.addEventListener('click', () => UI.showScreen('screen-filters'));
    if (btnClose) btnClose.addEventListener('click', () => UI.showScreen('screen-map'));
    if (btnApply) {
      btnApply.addEventListener('click', () => {
        UI.showScreen('screen-map');
        if (UI.rawHitos && UI.rawHitos.length > 0 && typeof UI.applyLiveFilters === 'function') {
          UI.applyLiveFilters();
        }
      });
    }

    if (btnAdd) {
      btnAdd.addEventListener('click', () => {
        const word = prompt('Escribe el nuevo criterio de búsqueda:');
        if (!word || word.trim().length < 2) return;
        const clean = word.trim();
        if (!this.state.some(item => item.term.toLowerCase() === clean.toLowerCase())) {
          this.state.push({ term: clean, checked: true });
          this.state.sort((a, b) => a.term.localeCompare(b, 'es'));
          this.saveState();
          this.render();
        }
      });
    }

    if (btnClear) {
      btnClear.addEventListener('click', () => {
        this.state.forEach(item => { item.checked = false; });
        this.saveState();
        this.render();
      });
    }
  },

  render() {
    const box = document.getElementById('criteria-list-box');
    if (!box) return;
    box.innerHTML = '';

    this.state.forEach((item, idx) => {
      const label = document.createElement('label');
      label.className = 'filter-check-item' + (item.checked ? ' checked' : '');
      label.style.cssText = 'display:flex; align-items:center; gap:12px; width:100%; padding:12px 14px; margin-bottom:6px; border-radius:10px; box-sizing:border-box; font-size:0.95rem;';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = item.checked;
      cb.style.cssText = 'width:19px; height:19px; accent-color:#f59e0b; flex:0 0 auto;';
      cb.addEventListener('change', () => {
        this.state[idx].checked = cb.checked;
        label.classList.toggle('checked', cb.checked);
        this.saveState();
      });

      const span = document.createElement('span');
      span.textContent = item.term;
      span.style.fontWeight = '600';

      label.appendChild(cb);
      label.appendChild(span);
      box.appendChild(label);
    });
  },

    filterList(hitos) {
    const active = this.state.filter(i => i.checked).map(i => i.term.toLowerCase());
    if (active.length === 0) return hitos;

    return hitos.filter(hito => {
      const realName = (hito.name || '').toLowerCase();

      return active.some(word => {
        if (word === 'comunidad') return hito.category === 'community';
        if (word === 'ruinas') {
          return realName.includes('ruina') || realName.includes('abandonad') || hito.subType === 'ruins';
        }
        if (word === 'vehículo') {
          return hito.subType === 'vehicle' || realName.includes('vehículo') || realName.includes('pecio') || realName.includes('avión') || realName.includes('locomotora');
        }
        return realName.includes(word);
      });
    });
  }
};
