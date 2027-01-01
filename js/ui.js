const UI = {
  allHitos: [],
  currentFilter: 'all',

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

    const btnOpenFavs = document.getElementById('btn-open-favs');
    if (btnOpenFavs) {
      btnOpenFavs.addEventListener('click', () => {
        this.currentFilter = 'favorites';
        document.querySelectorAll('.filter-chip').forEach(c => {
          c.classList.toggle('active', c.dataset.filter === 'favorites');
        });
        this.showScreen('screen-results');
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
      <span class="detail-tag">${hito.label} • A ${hito.distance} km</span>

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

    // Cargar fotos (comunidad + web)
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

      // Acción botón borrar foto seleccionada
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

      // Acción tarjeta "+ Añadir fotos" al final del carrusel
      const addInput = document.getElementById('detail-add-photos');
      if (addInput) {
        addInput.addEventListener('change', async (e) => {
          if (!e.target.files || e.target.files.length === 0) return;
          slot.querySelector('.photo-hint').textContent = '⏳ Subiendo fotos nuevas...';
          await Community.addPhotosToHito(hito, e.target.files);
          // Reabrir ficha actualizada
          this.openDetail(hito);
        });
      }
    };

    renderCarousel();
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
// Botón rápido para limpiar resultados, pines y círculo del mapa
document.addEventListener('DOMContentLoaded', () => {
  setTimeout(() => {
    const btnSearch = document.getElementById('btn-search');
    const btnClear = document.getElementById('btn-clear-search');
    if (btnSearch && btnClear) {
      btnSearch.addEventListener('click', () => {
        btnClear.classList.remove('hidden');
      });
      btnClear.addEventListener('click', () => {
        if (typeof UI !== 'undefined') {
          UI.allHitos = [];
          UI.rawHitos = [];
        }
        if (typeof MapController !== 'undefined') {
          if (Array.isArray(MapController.hitoMarkers)) {
            MapController.hitoMarkers.forEach(m => m.remove());
            MapController.hitoMarkers = [];
          }
          if (MapController.pinMarker) {
            MapController.pinMarker.remove();
            MapController.pinMarker = null;
          }
          MapController.currentPin = null;
          if (MapController.map && MapController.map.getSource('search-radius')) {
            MapController.map.getSource('search-radius').setData({ type: 'FeatureCollection', features: [] });
          }
          if (MapController.map && MapController.map.getSource('astro-rays')) {
            MapController.map.getSource('astro-rays').setData({ type: 'FeatureCollection', features: [] });
          }
        }
        document.getElementById('btn-results')?.classList.add('hidden');
        btnClear.classList.add('hidden');
        const status = document.getElementById('status-msg');
        if (status) status.textContent = 'Mapa limpio. Toca el mapa para poner un nuevo pin.';
      });
    }
  }, 1200);
});

