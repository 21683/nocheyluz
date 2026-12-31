const UI = {
  allHitos: [],
  currentFilter: 'all',
  geoTimer: null,

  init() {
    this.initSplash();
    MapController.init();
    this.bindEvents();
  },

  initSplash() {
    const splash = document.getElementById('splash-screen');
    if (!splash) return;

    const closeSplash = () => {
      splash.classList.add('fade-out');
      setTimeout(() => splash.remove(), 950);
    };

    splash.addEventListener('click', closeSplash);
    setTimeout(closeSplash, 3800);
  },

  bindEvents() {
    const on = (id, ev, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener(ev, fn);
    };

    on('radius-slider', 'input', (e) => {
      const val = parseInt(e.target.value, 10);
      const rVal = document.getElementById('radius-value');
      if (rVal) rVal.textContent = val;
      if (MapController.currentPin) {
        MapController.drawRadiusCircle(MapController.currentPin.lat, MapController.currentPin.lon, val);
      }
    });

    on('btn-open-favs', 'click', () => {
      this.currentFilter = 'favorites';
      document.querySelectorAll('.filter-chip').forEach(c => {
        c.classList.toggle('active', c.dataset.filter === 'favorites');
      });
      this.showScreen('screen-results');
    });

    on('btn-search', 'click', () => this.handleSearch());
    on('btn-results', 'click', () => this.showScreen('screen-results'));
    on('btn-back-to-map', 'click', () => this.showScreen('screen-map'));
    on('btn-detail-to-map', 'click', () => this.showScreen('screen-map'));
    on('btn-back-to-results', 'click', () => this.showScreen('screen-results'));

    on('btn-gps', 'click', () => {
      if (!navigator.geolocation) return alert('GPS no disponible.');
      document.getElementById('status-msg').textContent = '📡 Localizando posición GPS...';
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude } = pos.coords;
          MapController.flyTo(latitude, longitude, 14);
          MapController.setPin(latitude, longitude);
        },
        () => {
          document.getElementById('status-msg').textContent = '⚠️ Activa el GPS en tu móvil e inténtalo de nuevo.';
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
      );
    });

    on('btn-3d', 'click', (e) => {
      const active = MapController.toggle3D();
      e.currentTarget.classList.toggle('active', active);
    });

    on('btn-sat', 'click', (e) => {
      const isSat = MapController.toggleSatellite();
      e.currentTarget.classList.toggle('active', isSat);
    });

    // Lupa desplegable y buscador oficial IGN
    on('btn-toggle-place', 'click', () => {
      const box = document.getElementById('place-search-box');
      if (box) {
        box.classList.toggle('hidden');
        if (!box.classList.contains('hidden')) {
          document.getElementById('place-input')?.focus();
        }
      }
    });

    const runPlaceLookup = async (q, autoFlyFirst = false) => {
      const box = document.getElementById('place-suggestions');
      if (!q || q.trim().length < 2 || typeof Geocoder === 'undefined') {
        if (box) box.style.display = 'none';
        return;
      }
      if (box) {
        box.style.display = 'block';
        box.innerHTML = '<div class="suggestion-item">⏳ Buscando en IGN España...</div>';
      }
      const fn = Geocoder.search || Geocoder.searchPlace;
      if (typeof fn === 'function') {
        const places = await fn.call(Geocoder, q);
        this.renderSuggestions(places);
        if (autoFlyFirst && places && places.length > 0) {
          const first = places[0];
          const lat = parseFloat(first.lat);
          const lon = parseFloat(first.lon);
          box.style.display = 'none';
          document.getElementById('place-search-box')?.classList.add('hidden');
          MapController.flyTo(lat, lon, 14);
          MapController.setPin(lat, lon);
        }
      }
    };

    on('btn-go-place', 'click', () => {
      const q = document.getElementById('place-input')?.value || '';
      runPlaceLookup(q, true);
    });

    on('place-input', 'input', (e) => {
      clearTimeout(this.geoTimer);
      const q = e.target.value;
      const box = document.getElementById('place-suggestions');
      if (q.trim().length < 2) {
        if (box) {
          box.innerHTML = '';
          box.style.display = 'none';
        }
        return;
      }
      this.geoTimer = setTimeout(() => runPlaceLookup(q, false), 350);
    });

    document.querySelectorAll('.filter-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        this.currentFilter = chip.dataset.filter;
        this.renderResultsList();
      });
    });

    on('lightbox-close', 'click', () => this.closeLightbox());
    on('photo-lightbox', 'click', (e) => {
      if (e.target.id === 'photo-lightbox') this.closeLightbox();
    });
  },

  renderSuggestions(places) {
    const box = document.getElementById('place-suggestions');
    if (!box) return;
    box.innerHTML = '';

    if (!places || places.length === 0) {
      box.style.display = 'block';
      box.innerHTML = '<div class="suggestion-item">Sin resultados en IGN para ese nombre.</div>';
      return;
    }

    box.style.display = 'block';
    box.style.maxHeight = '220px';
    box.style.overflowY = 'auto';

    places.forEach(p => {
      const item = document.createElement('div');
      item.className = 'suggestion-item';
      item.textContent = p.display_name;
      item.addEventListener('click', () => {
        const lat = parseFloat(p.lat);
        const lon = parseFloat(p.lon);
        const inp = document.getElementById('place-input');
        if (inp) inp.value = p.display_name.split(',')[0];
        box.innerHTML = '';
        box.style.display = 'none';
        document.getElementById('place-search-box')?.classList.add('hidden');
        MapController.flyTo(lat, lon, 14);
        MapController.setPin(lat, lon);
      });
      box.appendChild(item);
    });
  },

  async handleSearch() {
    if (!MapController.currentPin) {
      const center = MapController.map.getCenter();
      MapController.setPin(center.lat, center.lng);
    }

    const radius = parseInt(document.getElementById('radius-slider').value, 10);
    const btn = document.getElementById('btn-search');
    const status = document.getElementById('status-msg');

    btn.disabled = true;
    btn.textContent = 'Buscando...';
    status.textContent = 'Escaneando mapa, topónimos y nube compartida...';

    try {
      const publicHitos = await Search.findHitos(MapController.currentPin.lat, MapController.currentPin.lon, radius);
      const commHitos = (typeof Community !== 'undefined')
        ? await Community.getInRadiusAsync(MapController.currentPin.lat, MapController.currentPin.lon, radius)
        : [];

      const rawCombined = [...commHitos, ...publicHitos];
      this.allHitos = (typeof Filters !== 'undefined' && typeof Filters.filterHitos === 'function')
        ? Filters.filterHitos(rawCombined)
        : (typeof Filters !== 'undefined' && typeof Filters.apply === 'function')
          ? Filters.apply(rawCombined)
          : rawCombined;

      MapController.plotHitos(this.allHitos);

      const resBtn = document.getElementById('btn-results');
      document.getElementById('results-count').textContent = this.allHitos.length;
      const badge = document.getElementById('results-badge');
      if (badge) badge.textContent = this.allHitos.length;
      resBtn.classList.remove('hidden');

      status.textContent = `✅ Encontrados ${this.allHitos.length} hitos (${commHitos.length} comunidad).`;
    } catch (err) {
      status.textContent = `❌ Error: ${err.message}`;
    } finally {
      btn.disabled = false;
      btn.textContent = '🔍 Buscar';
    }
  },

  showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => {
      s.classList.remove('active');
      s.classList.add('hidden');
    });
    const target = document.getElementById(screenId);
    if (target) {
      target.classList.add('active');
      target.classList.remove('hidden');
    }
    if (screenId === 'screen-results') this.renderResultsList();
  },

  renderResultsList() {
    const container = document.getElementById('results-list');
    if (!container) return;
    container.innerHTML = '';

    let filtered = [];
    if (this.currentFilter === 'favorites') {
      filtered = (typeof Favorites !== 'undefined') ? Favorites.getAll() : [];
    } else if (this.currentFilter === 'all') {
      filtered = this.allHitos;
    } else {
      filtered = this.allHitos.filter(h => h.category === this.currentFilter);
    }

    if (filtered.length === 0) {
      container.innerHTML = '<p class="status-text">No hay hitos en esta categoría.</p>';
      return;
    }

    filtered.forEach(hito => {
      const card = document.createElement('div');
      card.className = 'hito-card';
      const distLabel = hito.distance !== undefined ? `${hito.distance} km` : '⭐';
      card.innerHTML = `
        <div class="hito-info">
          <h3>${hito.name}</h3>
          <div class="hito-meta">${hito.label}</div>
        </div>
        <div class="hito-dist">${distLabel}</div>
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
      <span class="detail-tag">${hito.label} • A ${hito.distance || 0} km</span>

      <div class="detail-actions-row">
        <button id="btn-focus-hito-map" class="action-btn-map">🗺️ Mapa</button>
        <a href="${navUrl}" target="_blank" class="action-btn-gps">🧭 GPS</a>
        <button id="btn-toggle-fav" class="action-btn-gps" style="background:#1e293b; border:1px solid var(--border); flex:0 0 54px; font-size:1.1rem;" title="Guardar en Favoritos">🤍</button>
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

    document.getElementById('btn-show-astro-rays').addEventListener('click', () => {
      const dateLabel = document.getElementById('astro-date-picker').value || todayStr;
      MapController.showAstroRays(hito, astro, dateLabel);
    });

    document.getElementById('btn-focus-hito-map').addEventListener('click', () => {
      MapController.focusHito(hito);
    });

    const favBtn = document.getElementById('btn-toggle-fav');
    if (favBtn && typeof Favorites !== 'undefined') {
      favBtn.textContent = Favorites.isFavorite(hito) ? '❤️' : '🤍';
      favBtn.addEventListener('click', () => {
        const isNowFav = Favorites.toggle(hito);
        favBtn.textContent = isNowFav ? '❤️' : '🤍';
      });
    }

    if (hito.category === 'community' && hito.firebaseId) {
      const commRow = document.createElement('div');
      commRow.style.cssText = 'display:flex; gap:8px; margin-top:8px;';

      const editHitoBtn = document.createElement('button');
      editHitoBtn.textContent = '✏️ Editar Datos';
      editHitoBtn.style.cssText = 'flex:1; padding:10px; border-radius:10px; background:rgba(245,158,11,0.18); color:#fcd34d; border:1px solid var(--accent); font-size:0.82rem; font-weight:700; cursor:pointer;';
      editHitoBtn.addEventListener('click', () => Community.editHito(hito));

      const delHitoBtn = document.createElement('button');
      delHitoBtn.textContent = '🗑️ Eliminar';
      delHitoBtn.style.cssText = 'flex:1; padding:10px; border-radius:10px; background:rgba(239,68,68,0.12); color:#fca5a5; border:1px solid rgba(239,68,68,0.4); font-size:0.82rem; font-weight:700; cursor:pointer;';
      delHitoBtn.addEventListener('click', () => Community.deleteHito(hito.firebaseId));

      commRow.appendChild(editHitoBtn);
      commRow.appendChild(delHitoBtn);
      container.appendChild(commRow);
    }

    let photoList = [];
    if (Array.isArray(hito.customPhotos)) photoList.push(...hito.customPhotos);
    if (hito.customPhoto) photoList.push(hito.customPhoto);

    const webPhotos = await Media.fetchPhotos(hito.name, hito.lat, hito.lon);
    photoList = [...photoList, ...webPhotos];

    const renderCarousel = () => {
      const slot = document.getElementById('photo-slot');
      if (!slot) return;

      slot.innerHTML = `
        <div class="photo-carousel" id="detail-carousel">
          ${photoList.map((src, idx) => `<img src="${src}" data-src="${src}" alt="Foto ${idx + 1}" class="carousel-img">`).join('')}
          <label class="add-photo-card" title="Añadir más fotos desde galería">
            <span style="font-size:2rem; color:var(--accent);">+</span>
            <span style="font-size:0.8rem; font-weight:700; color:var(--text-main); text-align:center;">Añadir fotos</span>
            <input type="file" id="detail-add-photos" accept="image/*" multiple style="display:none;">
          </label>
        </div>
        <div id="photo-delete-bar" class="hidden" style="margin-bottom:8px; text-align:center;">
          <button id="btn-confirm-del-photo" style="background:#dc2626; color:#fff; border:none; padding:9px 16px; border-radius:10px; font-weight:800; font-size:0.85rem; cursor:pointer;">🗑️ Borrar foto seleccionada</button>
        </div>
        <p class="photo-hint">👆 Toca para ampliar • Mantén pulsada una foto para borrarla</p>
      `;

      let selectedPhotoSrc = null;
      let pressTimer = null;

      slot.querySelectorAll('.carousel-img').forEach(imgEl => {
        const src = imgEl.dataset.src;

        const startPress = () => {
          pressTimer = setTimeout(() => {
            slot.querySelectorAll('.carousel-img').forEach(i => i.style.outline = 'none');
            imgEl.style.outline = '3px solid #ef4444';
            selectedPhotoSrc = src;
            document.getElementById('photo-delete-bar').classList.remove('hidden');
          }, 550);
        };

        const cancelPress = () => clearTimeout(pressTimer);

        imgEl.addEventListener('touchstart', startPress);
        imgEl.addEventListener('mousedown', startPress);
        imgEl.addEventListener('touchend', cancelPress);
        imgEl.addEventListener('mouseup', cancelPress);
        imgEl.addEventListener('touchmove', cancelPress);

        imgEl.addEventListener('click', () => {
          if (selectedPhotoSrc === src) {
            imgEl.style.outline = 'none';
            selectedPhotoSrc = null;
            document.getElementById('photo-delete-bar').classList.add('hidden');
          } else {
            this.openLightbox(src);
          }
        });
      });

      const delPhotoBtn = document.getElementById('btn-confirm-del-photo');
      if (delPhotoBtn) {
        delPhotoBtn.addEventListener('click', async () => {
          if (!selectedPhotoSrc) return;
          delPhotoBtn.textContent = '⏳ Borrando...';
          await Community.removePhotoFromHito(hito, selectedPhotoSrc);
          photoList = photoList.filter(s => s !== selectedPhotoSrc);
          renderCarousel();
        });
      }

      const addInput = document.getElementById('detail-add-photos');
      if (addInput) {
        addInput.addEventListener('change', async (e) => {
          if (!e.target.files || e.target.files.length === 0) return;
          slot.querySelector('.photo-hint').textContent = '⏳ Subiendo fotos nuevas...';
          await Community.addPhotosToHito(hito, e.target.files);
          this.openDetail(hito);
        });
      }
    };

    renderCarousel();
  },

  openLightbox(src) {
    const lb = document.getElementById('photo-lightbox');
    const img = document.getElementById('lightbox-img');
    if (img) img.src = src;
    if (lb) lb.classList.remove('hidden');
  },

  closeLightbox() {
    const lb = document.getElementById('photo-lightbox');
    const img = document.getElementById('lightbox-img');
    if (lb) lb.classList.add('hidden');
    if (img) img.src = '';
  }
};
