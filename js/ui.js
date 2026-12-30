const UI = {
  allHitos: [],
  currentFilter: 'all',

  init() {
    MapController.init();
    this.bindEvents();
  },

  bindEvents() {
    const slider = document.getElementById('radius-slider');
    const radiusVal = document.getElementById('radius-value');
    slider.addEventListener('input', () => {
      radiusVal.textContent = slider.value;
      if (MapController.currentPin) {
        MapController.drawRadiusCircle(MapController.currentPin.lat, MapController.currentPin.lon, parseInt(slider.value, 10));
      }
    });

    document.getElementById('btn-gps').addEventListener('click', () => {
      if (!navigator.geolocation) return alert('Tu dispositivo no soporta GPS.');
      document.getElementById('status-msg').textContent = 'Localizando tu posición...';
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude } = pos.coords;
          MapController.setPin(latitude, longitude);
          MapController.flyTo(latitude, longitude, 13);
        },
        () => alert('No se pudo obtener el GPS. Toca directamente en el mapa.')
      );
    });

    const btn3D = document.getElementById('btn-3d');
    btn3D.addEventListener('click', () => {
      const active = MapController.toggle3D();
      btn3D.classList.toggle('active', active);
    });

    const btnSat = document.getElementById('btn-sat');
    if (btnSat) {
      btnSat.addEventListener('click', () => {
        const active = MapController.toggleSatellite();
        btnSat.classList.toggle('active', active);
      });
    }

    const btnTogglePlace = document.getElementById('btn-toggle-place');
    const placeBox = document.getElementById('place-search-box');
    const placeInput = document.getElementById('place-input');
    const btnGoPlace = document.getElementById('btn-go-place');
    const suggestionsBox = document.getElementById('place-suggestions');

    if (btnTogglePlace && placeBox) {
      btnTogglePlace.addEventListener('click', () => {
        placeBox.classList.toggle('hidden');
        if (!placeBox.classList.contains('hidden')) placeInput.focus();
      });

      const runPlaceSearch = async () => {
        const text = placeInput.value.trim();
        if (!text) return;
        suggestionsBox.innerHTML = '<div class="place-item">Buscando lugar...</div>';
        const places = await Geocoder.searchPlace(text);
        suggestionsBox.innerHTML = '';

        if (places.length === 0) {
          suggestionsBox.innerHTML = '<div class="place-item">No encontrado. Prueba otro nombre.</div>';
          return;
        }

        places.forEach(pl => {
          const item = document.createElement('div');
          item.className = 'place-item';
          item.textContent = pl.display_name;
          item.addEventListener('click', () => {
            const lat = parseFloat(pl.lat);
            const lon = parseFloat(pl.lon);
            MapController.flyTo(lat, lon, 13);
            MapController.setPin(lat, lon);
            placeBox.classList.add('hidden');
            suggestionsBox.innerHTML = '';
          });
          suggestionsBox.appendChild(item);
        });
      };

      btnGoPlace.addEventListener('click', runPlaceSearch);
      placeInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') runPlaceSearch();
      });
    }

    document.getElementById('btn-search').addEventListener('click', () => this.handleSearch());
    document.getElementById('btn-results').addEventListener('click', () => this.showScreen('screen-results'));
    document.getElementById('btn-back-to-map').addEventListener('click', () => this.showScreen('screen-map'));
    document.getElementById('btn-back-to-results').addEventListener('click', () => this.showScreen('screen-results'));
    document.getElementById('btn-detail-to-map').addEventListener('click', () => this.showScreen('screen-map'));

    document.querySelectorAll('.filter-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        this.currentFilter = chip.dataset.filter;
        this.renderResultsList();
      });
    });
  },
  async handleSearch() {
    if (!MapController.currentPin) {
      alert('Primero toca en el mapa (o pulsa 📍) para poner el pin de inicio.');
      return;
    }

    const radius = parseInt(document.getElementById('radius-slider').value, 10);
    const statusMsg = document.getElementById('status-msg');

    statusMsg.textContent = `Filtrando hitos fotogénicos en ${radius} km...`;

    try {
      const publicHitos = await Search.findHitos(MapController.currentPin.lat, MapController.currentPin.lon, radius);
      const commHitos = (typeof Community !== 'undefined')
        ? await Community.getInRadiusAsync(MapController.currentPin.lat, MapController.currentPin.lon, radius)
        : [];

      this.rawHitos = [...commHitos, ...publicHitos].sort((a, b) => a.distance - b.distance);
      this.applyLiveFilters();
    } catch (err) {
      statusMsg.textContent = 'Error al buscar. Inténtalo de nuevo en unos segundos.';
      console.error(err);
    }
  },

  applyLiveFilters() {
    const statusMsg = document.getElementById('status-msg');
    const btnResults = document.getElementById('btn-results');

    this.allHitos = (typeof Filters !== 'undefined')
      ? Filters.filterList(this.rawHitos || [])
      : (this.rawHitos || []);

    MapController.plotHitos(this.allHitos);

    document.getElementById('results-count').textContent = this.allHitos.length;
    document.getElementById('results-badge').textContent = this.allHitos.length;
    btnResults.classList.remove('hidden');

    statusMsg.textContent = `¡Listo! ${this.allHitos.length} hitos cribados. Pulsa "Resultados".`;
    if (document.getElementById('screen-results').classList.contains('active')) {
      this.renderResultsList();
    }
  },

  renderResultsList() {
    const container = document.getElementById('results-list');
    container.innerHTML = '';

    const filtered = this.currentFilter === 'all'
      ? this.allHitos
      : this.allHitos.filter(h => h.category === this.currentFilter);

    if (filtered.length === 0) {
      container.innerHTML = '<p class="status-text">No hay hitos en esta categoría dentro del radio.</p>';
      return;
    }

    filtered.forEach(hito => {
      const card = document.createElement('div');
      card.className = 'hito-card';
      card.innerHTML = `
        <div class="hito-info">
          <h3>${hito.name}</h3>
          <div class="hito-meta">${hito.label}</div>
        </div>
        <div class="hito-dist">${hito.distance} km</div>
      `;
      card.addEventListener('click', () => this.openDetail(hito));
      container.appendChild(card);
    });
  },

  async openDetail(hito) {
    this.showScreen('screen-detail');
    const container = document.getElementById('detail-content');
    const todayStr = new Date().toISOString().split('T')[0];
    let selectedDate = new Date();
    let astro = Astro.getAstroData(hito.lat, hito.lon, selectedDate);
    const navUrl = Media.getNavigationUrl(hito.lat, hito.lon);

    container.innerHTML = `
      <div id="photo-slot"></div>
      <h1 class="detail-title">${hito.name}</h1>
      <span class="detail-tag">${hito.label} • A ${hito.distance} km</span>

      <div class="detail-actions-row">
        <button id="btn-focus-hito-map" class="action-btn-map">🗺️ Ver en Mapa</button>
        <a href="${navUrl}" target="_blank" class="action-btn-gps">🧭 Cómo llegar</a>
      </div>

      <div class="info-box">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; gap:8px;">
          <h4 style="margin:0;">☀️ Sol y 🌙 Luna (<span id="astro-moon-pct">${astro.moonPhase}</span>)</h4>
          <input type="date" id="astro-date-picker" value="${todayStr}" style="background:#0b0f19; color:#f59e0b; border:1px solid var(--accent); border-radius:8px; padding:4px 8px; font-size:0.82rem; font-weight:700;">
        </div>
        <div class="astro-grid" id="astro-grid-box">
          <div class="astro-cell"><span>🌅 Salida Sol</span><strong>${astro.sunrise} (${astro.sunriseAz})</strong></div>
          <div class="astro-cell"><span>🌇 Puesta Sol</span><strong>${astro.sunset} (${astro.sunsetAz})</strong></div>
          <div class="astro-cell"><span>🌔 Salida Luna</span><strong>${astro.moonrise} (${astro.moonriseAz})</strong></div>
          <div class="astro-cell"><span>🌘 Puesta Luna</span><strong>${astro.moonset} (${astro.moonsetAz})</strong></div>
        </div>
        <button id="btn-show-astro-rays" class="btn-primary" style="width:100%; margin-top:10px; padding:10px; font-size:0.88rem;">🎯 Ver Rayos Sol/Luna en el Mapa</button>
      </div>

      <div class="info-box">
        <h4>📍 Situación y Accesibilidad</h4>
        <div class="info-row"><span>Coordenadas:</span><strong>${hito.lat.toFixed(5)}, ${hito.lon.toFixed(5)}</strong></div>
        <div class="info-row"><span>Entorno:</span><strong>${hito.locality || 'Zona rural'}</strong></div>
        <div class="info-row"><span>Altitud:</span><strong>${hito.elevation || 'Ver en mapa'}</strong></div>
        <div class="info-row"><span>Acceso:</span><strong>${hito.access}</strong></div>
        <p class="hito-meta" style="margin-top:8px; line-height:1.4;">${hito.description}</p>
      </div>
    `;

    // Recalcular al cambiar la fecha en el calendario
    document.getElementById('astro-date-picker').addEventListener('change', (e) => {
      if (!e.target.value) return;
      selectedDate = new Date(e.target.value + 'T12:00:00');
      astro = Astro.getAstroData(hito.lat, hito.lon, selectedDate);
      document.getElementById('astro-moon-pct').textContent = astro.moonPhase;
      document.getElementById('astro-grid-box').innerHTML = `
        <div class="astro-cell"><span>🌅 Salida Sol</span><strong>${astro.sunrise} (${astro.sunriseAz})</strong></div>
        <div class="astro-cell"><span>🌇 Puesta Sol</span><strong>${astro.sunset} (${astro.sunsetAz})</strong></div>
        <div class="astro-cell"><span>🌔 Salida Luna</span><strong>${astro.moonrise} (${astro.moonriseAz})</strong></div>
        <div class="astro-cell"><span>🌘 Puesta Luna</span><strong>${astro.moonset} (${astro.moonsetAz})</strong></div>
      `;
    });

    // Pintar los 4 rayos sobre el mapa
    document.getElementById('btn-show-astro-rays').addEventListener('click', () => {
      const dateLabel = document.getElementById('astro-date-picker').value || todayStr;
      MapController.showAstroRays(hito, astro, dateLabel);
    });

    document.getElementById('btn-focus-hito-map').addEventListener('click', () => {
      MapController.focusHito(hito);
    });

    // Cargar todas las fotos (comunidad múltiple, foto única antigua o Wikimedia)
    let photoList = [];
    if (Array.isArray(hito.customPhotos)) photoList.push(...hito.customPhotos);
    if (hito.customPhoto) photoList.push(hito.customPhoto);

    const webPhotos = await Media.fetchPhotos(hito.name, hito.lat, hito.lon);
    photoList = [...photoList, ...webPhotos];

    if (photoList.length > 0) {
      const slot = document.getElementById('photo-slot');
      slot.innerHTML = `
        <div class="photo-carousel">
          ${photoList.map((src, idx) => `<img src="${src}" alt="${hito.name} ${idx + 1}" class="carousel-img">`).join('')}
        </div>
        <p class="photo-hint">👆 Toca cualquier foto para ampliarla (${photoList.length} disponible${photoList.length > 1 ? 's' : ''})</p>
      `;

      slot.querySelectorAll('.carousel-img').forEach(imgEl => {
        imgEl.addEventListener('click', () => this.openLightbox(imgEl.src));
      });
    }
  },

  openLightbox(src) {
    let lb = document.getElementById('photo-lightbox');
    if (!lb) {
      lb = document.createElement('div');
      lb.id = 'photo-lightbox';
      lb.className = 'lightbox-overlay';

      const closeBtn = document.createElement('button');
      closeBtn.className = 'lightbox-close';
      closeBtn.textContent = '✕ Cerrar Foto';
      closeBtn.addEventListener('click', () => lb.classList.add('hidden'));

      const bigImg = document.createElement('img');
      bigImg.id = 'lb-img';

      lb.appendChild(closeBtn);
      lb.appendChild(bigImg);
      lb.addEventListener('click', (e) => {
        if (e.target === lb) lb.classList.add('hidden');
      });
      document.body.appendChild(lb);
    }
    document.getElementById('lb-img').src = src;
    lb.classList.remove('hidden');
  },

  showScreen(screenId) {
    if (screenId === 'screen-results') this.renderResultsList();
    document.querySelectorAll('.screen').forEach(s => {
      s.classList.remove('active');
      s.classList.add('hidden');
    });
    const target = document.getElementById(screenId);
    target.classList.remove('hidden');
    target.classList.add('active');
  }
};
