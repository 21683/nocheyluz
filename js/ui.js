const UI = {
  allHitos: [],
  currentFilter: 'all',

  init() {
    MapController.init();
    this.bindEvents();
  },

  bindEvents() {
    // Deslizador de radio
    const slider = document.getElementById('radius-slider');
    const radiusVal = document.getElementById('radius-value');
    slider.addEventListener('input', () => {
      radiusVal.textContent = slider.value;
      if (MapController.currentPin) {
        MapController.drawRadiusCircle(MapController.currentPin.lat, MapController.currentPin.lon, parseInt(slider.value, 10));
      }
    });

    // Botón GPS
    document.getElementById('btn-gps').addEventListener('click', () => {
      if (!navigator.geolocation) return alert('Tu dispositivo no soporta GPS.');
      document.getElementById('status-msg').textContent = 'Localizando tu posición...';
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude } = pos.coords;
          MapController.setPin(latitude, longitude);
          MapController.flyTo(latitude, longitude, 12);
        },
        () => alert('No se pudo obtener el GPS. Toca directamente en el mapa.')
      );
    });

    // Botón 2D / 3D
    const btn3D = document.getElementById('btn-3d');
    btn3D.addEventListener('click', () => {
      const active = MapController.toggle3D();
      btn3D.classList.toggle('active', active);
    });

    // Botón Vista Mapa / IGN / Satélite
    const btnSat = document.getElementById('btn-sat');
    if (btnSat) {
      btnSat.addEventListener('click', () => {
        const active = MapController.toggleSatellite();
        btnSat.classList.toggle('active', active);
      });
    }

    // Buscador de pueblos / lugares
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

    // Botón Buscar Hitos
    document.getElementById('btn-search').addEventListener('click', () => this.handleSearch());

    // Navegación entre pantallas y botones ATRÁS
    document.getElementById('btn-results').addEventListener('click', () => this.showScreen('screen-results'));
    document.getElementById('btn-back-to-map').addEventListener('click', () => this.showScreen('screen-map'));
    document.getElementById('btn-back-to-results').addEventListener('click', () => this.showScreen('screen-results'));
    document.getElementById('btn-detail-to-map').addEventListener('click', () => this.showScreen('screen-map'));

    // Filtros en la caja de resultados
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
    const btnResults = document.getElementById('btn-results');

    statusMsg.textContent = `Rastreando hitos en ${radius} km a la redonda...`;

    try {
      const publicHitos = await Search.findHitos(MapController.currentPin.lat, MapController.currentPin.lon, radius);
      const commHitos = (typeof Community !== 'undefined')
        ? Community.getInRadius(MapController.currentPin.lat, MapController.currentPin.lon, radius)
        : [];

      this.allHitos = [...commHitos, ...publicHitos].sort((a, b) => a.distance - b.distance);
      MapController.plotHitos(this.allHitos);

      document.getElementById('results-count').textContent = this.allHitos.length;
      document.getElementById('results-badge').textContent = this.allHitos.length;
      btnResults.classList.remove('hidden');

      statusMsg.textContent = `¡Listo! ${this.allHitos.length} hitos encontrados. Pulsa "Resultados".`;
    } catch (err) {
      statusMsg.textContent = 'Error al buscar. Inténtalo de nuevo en unos segundos.';
      console.error(err);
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
    const astro = Astro.getAstroData(hito.lat, hito.lon);
    const navUrl = Media.getNavigationUrl(hito.lat, hito.lon);

    container.innerHTML = `
      <div id="photo-slot"></div>
      <h1 class="detail-title">${hito.name}</h1>
      <span class="detail-tag">${hito.label} • A ${hito.distance} km</span>

      <div class="info-box">
        <h4>☀️ Sol y 🌙 Luna (Alineaciones Hoy)</h4>
        <div class="info-row"><span>Salida del Sol:</span><strong>${astro.sunrise} (Acimut ${astro.sunriseAz})</strong></div>
        <div class="info-row"><span>Puesta del Sol:</span><strong>${astro.sunset} (Acimut ${astro.sunsetAz})</strong></div>
        <div class="info-row"><span>Salida de la Luna:</span><strong>${astro.moonrise} (Acimut ${astro.moonriseAz})</strong></div>
        <div class="info-row"><span>Puesta de la Luna:</span><strong>${astro.moonset} (Acimut ${astro.moonsetAz})</strong></div>
        <div class="info-row"><span>Iluminación Lunar:</span><strong>${astro.moonPhase}</strong></div>
      </div>

      <div class="info-box">
        <h4>📍 Situación y Accesibilidad</h4>
        <div class="info-row"><span>Coordenadas:</span><strong>${hito.lat.toFixed(5)}, ${hito.lon.toFixed(5)}</strong></div>
        <div class="info-row"><span>Acceso:</span><strong>${hito.access}</strong></div>
        <p class="hito-meta" style="margin-top:8px;">${hito.description}</p>
        <a href="${navUrl}" target="_blank" class="route-btn">🧭 Cómo llegar (Abrir Ruta GPS)</a>
      </div>
    `;

    if (hito.customPhoto) {
      document.getElementById('photo-slot').innerHTML = `<img src="${hito.customPhoto}" alt="${hito.name}" class="detail-photo">`;
    } else {
      const photoUrl = await Media.fetchPhoto(hito.name, hito.lat, hito.lon);
      if (photoUrl) {
        document.getElementById('photo-slot').innerHTML = `<img src="${photoUrl}" alt="${hito.name}" class="detail-photo">`;
      }
    }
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

