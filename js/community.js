const Community = {
  STORAGE_KEY: 'nocheyluz_community_hitos',
  tempPhotoBase64: null,

  init() {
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

    // Comprimir foto seleccionada para guardarla ligera
    photoInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const maxW = 800;
          const scale = Math.min(1, maxW / img.width);
          canvas.width = img.width * scale;
          canvas.height = img.height * scale;
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          this.tempPhotoBase64 = canvas.toDataURL('image/jpeg', 0.72);
          document.getElementById('add-photo-preview').innerHTML =
            `<img src="${this.tempPhotoBase64}" class="detail-photo" style="margin-top:8px; height:150px;">`;
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.saveHito();
    });

    if (btnExport) {
      btnExport.addEventListener('click', () => this.shareCommunityPack());
    }
  },

  prepareForm() {
    this.tempPhotoBase64 = null;
    document.getElementById('community-form').reset();
    document.getElementById('add-photo-preview').innerHTML = '';

    // Si ya hay un pin puesto en el mapa, rellenar sus coordenadas automáticamente
    if (MapController.currentPin) {
      document.getElementById('add-lat').value = MapController.currentPin.lat.toFixed(6);
      document.getElementById('add-lon').value = MapController.currentPin.lon.toFixed(6);
    }
  },

  saveHito() {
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

    const accessFull = walkDist ? `${carAccess} (A pie: ${walkDist})` : carAccess;

    const newHito = {
      id: 'comm-' + Date.now(),
      name: `⭐ ${name}`,
      lat: lat,
      lon: lon,
      distance: MapController.currentPin
        ? Search.calcDistanceKm(MapController.currentPin.lat, MapController.currentPin.lon, lat, lon)
        : 0,
      category: 'community',
      subCategory: catType,
      label: '⭐ Aporte Comunidad • ' + catType,
      access: accessFull,
      description: notes || 'Punto verificado por la comunidad NocheYLuz.',
      customPhoto: this.tempPhotoBase64
    };

    const list = this.getAll();
    list.push(newHito);
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(list));

    alert('¡Hito guardado y añadido al mapa!');
    UI.showScreen('screen-map');
    MapController.flyTo(lat, lon, 14);
    if (MapController.currentPin) {
      UI.handleSearch(); // Refrescar búsqueda para incluirlo
    } else {
      MapController.plotHitos(list);
    }
  },

  getAll() {
    try {
      return JSON.parse(localStorage.getItem(this.STORAGE_KEY)) || [];
    } catch {
      return [];
    }
  },

  getInRadius(lat, lon, radiusKm) {
    return this.getAll()
      .map(h => ({
        ...h,
        distance: Search.calcDistanceKm(lat, lon, h.lat, h.lon)
      }))
      .filter(h => h.distance <= radiusKm);
  },

  shareCommunityPack() {
    const list = this.getAll();
    if (list.length === 0) return alert('Aún no has guardado ningún hito propio.');
    const summary = list.map(h => `• ${h.name} (${h.lat.toFixed(5)}, ${h.lon.toFixed(5)}) - ${h.access}`).join('\n');
    const p = 'https:/' + '/';
    const waUrl = `${p}api.whatsapp` + `.c` + `om/send?text=${encodeURIComponent('🌙 Hitos NocheYLuz:\n\n' + summary)}`;
    window.open(waUrl, '_blank');
  }
};
