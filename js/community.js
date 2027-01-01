const DB_HOST = 'nocheyluz-default-rtdb.europe-west1.firebasedatabase' + '.a' + 'pp';
const DB_URL = 'https:/' + '/' + DB_HOST + '/hitos.json';

const Community = {
  STORAGE_KEY: 'nocheyluz_community_cache',
  cloudHitos: [],
  tempPhotosBase64: [],

  async init() {
    this.loadLocalCache();
    this.bindEvents();
    await this.syncFromCloud();
  },

  bindEvents() {
    const btnOpen = document.getElementById('btn-open-add');
    const btnClose = document.getElementById('btn-close-add');
    const btnUseGps = document.getElementById('add-use-gps');
    const photoInput = document.getElementById('add-photo-input');
    const form = document.getElementById('community-form');
    const btnExport = document.getElementById('btn-export-hitos');

    if (!btnOpen || !form) return;

    btnOpen.addEventListener('click', () => {
      this.prepareForm();
      UI.showScreen('screen-add');
    });

    btnClose.addEventListener('click', () => UI.showScreen('screen-map'));

    btnUseGps.addEventListener('click', () => {
      if (!navigator.geolocation) return alert('GPS no disponible.');
      btnUseGps.textContent = 'Buscando satélites...';
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          document.getElementById('add-lat').value = pos.coords.latitude.toFixed(6);
          document.getElementById('add-lon').value = pos.coords.longitude.toFixed(6);
          btnUseGps.textContent = '📍 Coordenadas GPS fijadas';
        },
        () => {
          alert('No se pudo obtener GPS.');
          btnUseGps.textContent = '📍 Usar mi GPS actual';
        },
        { enableHighAccuracy: true }
      );
    });

    // Procesar y comprimir múltiples fotos (hasta 5)
    photoInput.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files).slice(0, 5);
      if (files.length === 0) return;

      const preview = document.getElementById('add-photo-preview');
      preview.innerHTML = '<span class="hito-meta">Procesando fotos...</span>';
      this.tempPhotosBase64 = [];

      for (const file of files) {
        const compressed = await this.compressImage(file);
        if (compressed) this.tempPhotosBase64.push(compressed);
      }

      preview.innerHTML = this.tempPhotosBase64
        .map(src => `<img src="${src}" style="width:110px; height:90px; object-fit:cover; border-radius:8px; flex-shrink:0; border:1px solid var(--accent);">`)
        .join('');
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.saveHito();
    });

    if (btnExport) {
      btnExport.addEventListener('click', () => this.shareCommunityPack());
    }
  },

  compressImage(file) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const maxW = 640;
          const scale = Math.min(1, maxW / img.width);
          canvas.width = img.width * scale;
          canvas.height = img.height * scale;
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.62));
        };
        img.onerror = () => resolve(null);
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  },

  editingHito: null,

  prepareForm(hitoToEdit = null) {
    this.editingHito = hitoToEdit;
    this.tempPhotosBase64 = [];
    document.getElementById('community-form').reset();
    document.getElementById('add-photo-preview').innerHTML = '';

    const titleEl = document.querySelector('#screen-add .panel-header h2');
    const submitBtn = document.querySelector('#community-form button[type="submit"]');

    if (hitoToEdit) {
      if (titleEl) titleEl.textContent = 'Editar Hito Comunidad';
      if (submitBtn) submitBtn.textContent = '💾 Guardar Cambios';
      document.getElementById('add-name').value = hitoToEdit.name.replace('⭐ ', '');
      document.getElementById('add-lat').value = hitoToEdit.lat;
      document.getElementById('add-lon').value = hitoToEdit.lon;
      document.getElementById('add-notes').value = hitoToEdit.description || '';
    } else {
      if (titleEl) titleEl.textContent = 'Etiquetar Nuevo Hito';
      if (submitBtn) submitBtn.textContent = '💾 Guardar Hito en el Mapa';
      if (MapController.currentPin) {
        document.getElementById('add-lat').value = MapController.currentPin.lat.toFixed(6);
        document.getElementById('add-lon').value = MapController.currentPin.lon.toFixed(6);
      }
    }
  },

  editHito(hito) {
    this.prepareForm(hito);
    UI.showScreen('screen-add');
  },

  async syncFromCloud() {
    try {
      const res = await fetch(DB_URL);
      const data = await res.json();
      if (data && typeof data === 'object') {
        this.cloudHitos = Object.keys(data).map(key => ({
          ...data[key],
          firebaseId: key
        }));
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.cloudHitos));
      } else {
        this.cloudHitos = [];
      }
    } catch (e) {
      console.warn('Sin conexión a nube, usando copia local:', e);
    }
  },

  loadLocalCache() {
    try {
      this.cloudHitos = JSON.parse(localStorage.getItem(this.STORAGE_KEY)) || [];
    } catch {
      this.cloudHitos = [];
    }
  },

  async saveHito() {
    const name = document.getElementById('add-name').value.trim();
    const lat = parseFloat(document.getElementById('add-lat').value);
    const lon = parseFloat(document.getElementById('add-lon').value);
    const catType = document.getElementById('add-category').value;
    const carAccess = document.getElementById('add-access').value;
    const walkDist = document.getElementById('add-walk').value.trim();
    const notes = document.getElementById('add-notes').value.trim();

    if (!name || isNaN(lat) || isNaN(lon)) {
      alert('Pon un nombre y unas coordenadas válidas.');
      return;
    }

    const submitBtn = document.querySelector('#community-form button[type="submit"]');
    if (submitBtn) submitBtn.textContent = '⏳ Guardando en la nube...';

    const accessFull = walkDist ? `${carAccess} (A pie: ${walkDist})` : carAccess;

    try {
      if (this.editingHito && this.editingHito.firebaseId) {
        // Actualizar hito existente conservando fotos previas + nuevas si se añadieron
        const prevPhotos = [];
        if (Array.isArray(this.editingHito.customPhotos)) prevPhotos.push(...this.editingHito.customPhotos);
        if (this.editingHito.customPhoto) prevPhotos.push(this.editingHito.customPhoto);
        const mergedPhotos = [...prevPhotos, ...this.tempPhotosBase64];

        const patchUrl = 'https:/' + '/' + DB_HOST + `/hitos/${this.editingHito.firebaseId}.json`;
        const res = await fetch(patchUrl, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: `⭐ ${name}`,
            lat,
            lon,
            subCategory: catType,
            label: '⭐ Comunidad • ' + catType,
            access: accessFull,
            description: notes || this.editingHito.description,
            customPhotos: mergedPhotos,
            customPhoto: null
          })
        });
        if (!res.ok) throw new Error('Error actualizando');
        this.editingHito = null;
        await this.syncFromCloud();
        alert('¡Hito actualizado en la nube!');
      } else {
        const newHito = {
          id: 'comm-' + Date.now(),
          name: `⭐ ${name}`,
          lat,
          lon,
          category: 'community',
          subCategory: catType,
          label: '⭐ Comunidad • ' + catType,
          locality: (typeof Auth !== 'undefined' && Auth.user) ? `Aportado por ${Auth.user.email}` : 'Comunidad NocheYLuz',
          elevation: 'Ver relieve en mapa',
          access: accessFull,
          description: notes || 'Punto verificado por la comunidad NocheYLuz.',
          customPhotos: this.tempPhotosBase64,
          createdAt: new Date().toISOString()
        };

        const res = await fetch(DB_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newHito)
        });
        if (!res.ok) throw new Error('Error al guardar en Firebase');
        await this.syncFromCloud();
        alert('¡Hito compartido en la nube!');
      }

      UI.showScreen('screen-map');
      MapController.flyTo(lat, lon, 15);
      if (MapController.currentPin) {
        UI.handleSearch();
      } else {
        MapController.plotHitos(this.cloudHitos);
      }
    } catch (err) {
      alert('No se pudo conectar con la nube ahora mismo.');
      console.error(err);
    } finally {
      if (submitBtn) submitBtn.textContent = '💾 Guardar Hito en el Mapa';
    }
  },

  async getInRadiusAsync(lat, lon, radiusKm) {
    await this.syncFromCloud();
    return this.getInRadius(lat, lon, radiusKm);
  },

  getInRadius(lat, lon, radiusKm) {
    return this.cloudHitos
      .map(h => ({
        ...h,
        distance: Search.calcDistanceKm(lat, lon, h.lat, h.lon)
      }))
      .filter(h => h.distance <= radiusKm);
  },

    async addPhotosToHito(hito, fileList) {
    const files = Array.from(fileList).slice(0, 5);
    if (files.length === 0) return null;

    const newCompressed = [];
    for (const f of files) {
      const c = await this.compressImage(f);
      if (c) newCompressed.push(c);
    }
    if (newCompressed.length === 0) return null;

    // Unificar fotos previas si las tenía
    const existing = [];
    if (Array.isArray(hito.customPhotos)) existing.push(...hito.customPhotos);
    if (hito.customPhoto) existing.push(hito.customPhoto);
    const updatedPhotos = [...existing, ...newCompressed];

    if (hito.category === 'community' && hito.firebaseId) {
      // Actualizar hito existente en Firebase
      const patchUrl = 'https:/' + '/' + DB_HOST + `/hitos/${hito.firebaseId}.json`;
      await fetch(patchUrl, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customPhotos: updatedPhotos, customPhoto: null })
      });
      await this.syncFromCloud();
      hito.customPhotos = updatedPhotos;
      delete hito.customPhoto;
      return updatedPhotos;
    } else {
      // Si era un hito público del mapa, guardarlo en la nube con sus nuevas fotos
      const newEntry = {
        id: 'comm-' + Date.now(),
        name: hito.name.startsWith('⭐') ? hito.name : `⭐ ${hito.name}`,
        lat: hito.lat,
        lon: hito.lon,
        category: 'community',
        label: '⭐ Comunidad • ' + (hito.label || 'Hito con fotos'),
        locality: hito.locality || 'Entorno rural',
        elevation: hito.elevation || 'Ver en mapa',
        access: hito.access || 'Consultar acceso',
        description: hito.description || 'Hito enriquecido con fotos por la comunidad.',
        customPhotos: updatedPhotos,
        createdAt: new Date().toISOString()
      };
      await fetch(DB_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newEntry)
      });
      await this.syncFromCloud();
      return updatedPhotos;
    }
  },

  async removePhotoFromHito(hito, photoSrc) {
    if (hito.category === 'community' && hito.firebaseId) {
      const existing = [];
      if (Array.isArray(hito.customPhotos)) existing.push(...hito.customPhotos);
      if (hito.customPhoto) existing.push(hito.customPhoto);

      const updated = existing.filter(src => src !== photoSrc);
      const patchUrl = 'https:/' + '/' + DB_HOST + `/hitos/${hito.firebaseId}.json`;
      await fetch(patchUrl, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customPhotos: updated, customPhoto: null })
      });
      await this.syncFromCloud();
      hito.customPhotos = updated;
      delete hito.customPhoto;
    } else {
      Media.hideWebPhoto(photoSrc);
    }
  },

  async deleteHito(firebaseId) {
    if (!firebaseId) return;
    if (!confirm('¿Seguro que quieres borrar este hito completo de la nube?')) return;

    try {
      const delUrl = 'https:/' + '/' + DB_HOST + `/hitos/${firebaseId}.json`;
      const res = await fetch(delUrl, { method: 'DELETE' });
      if (!res.ok) throw new Error('Error al borrar');

      await this.syncFromCloud();
      alert('Hito eliminado.');
      UI.showScreen('screen-map');
      if (MapController.currentPin) UI.handleSearch();
    } catch {
      alert('No se pudo borrar ahora mismo.');
    }
  },

  shareCommunityPack() {
    if (this.cloudHitos.length === 0) return alert('Aún no hay hitos compartidos en la nube.');
    const summary = this.cloudHitos.map(h => `• ${h.name} (${h.lat.toFixed(5)}, ${h.lon.toFixed(5)}) - ${h.access}`).join('\n');
    const p = 'https:/' + '/';
    const waUrl = `${p}api.whatsapp` + `.c` + `om/send?text=${encodeURIComponent('🌙 Hitos Compartidos en NocheYLuz:\n\n' + summary)}`;
    window.open(waUrl, '_blank');
  }
};
