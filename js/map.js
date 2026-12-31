const MapController = {
  map: null,
  pinMarker: null,
  hitoMarkers: [],
  currentPin: null,
  is3D: true,
  mapMode: 0, // 0: Satélite PNOA, 1: Topográfico IGN, 2: Mapa Noche, 3: Contaminación Lumínica

  init() {
    this.map = new maplibregl.Map({
      container: 'map',
      style: CONFIG.mapStyle,
      center: CONFIG.defaultCenter,
      zoom: CONFIG.defaultZoom,
      pitch: 55,
      bearing: 0
    });

    this.map.on('load', () => {
      document.getElementById('map').classList.add('satellite-mode');
      this.setupRadiusLayer();
      this.setupAstroLayer();
      if (this.map.getSource('terrain-dem')) {
        this.map.setTerrain({ source: 'terrain-dem', exaggeration: 1.5 });
      }
    });

    this.map.on('click', (e) => {
      this.setPin(e.lngLat.lat, e.lngLat.lng);
    });
  },

  setPin(lat, lon) {
    this.currentPin = { lat, lon };

    if (!this.pinMarker) {
      this.pinMarker = new maplibregl.Marker({ color: '#f59e0b' })
        .setLngLat([lon, lat])
        .addTo(this.map);
    } else {
      this.pinMarker.setLngLat([lon, lat]);
    }

    const radius = parseInt(document.getElementById('radius-slider').value, 10);
    this.drawRadiusCircle(lat, lon, radius);
    document.getElementById('status-msg').textContent = `Pin fijado (${lat.toFixed(4)}, ${lon.toFixed(4)}). Pulsa Buscar.`;
  },

  setupRadiusLayer() {
    this.map.addSource('search-radius', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] }
    });

    this.map.addLayer({
      id: 'search-radius-fill',
      type: 'fill',
      source: 'search-radius',
      paint: { 'fill-color': '#f59e0b', 'fill-opacity': 0.14 }
    });

    this.map.addLayer({
      id: 'search-radius-line',
      type: 'line',
      source: 'search-radius',
      paint: { 'line-color': '#f59e0b', 'line-width': 2 }
    });
  },

  setupAstroLayer() {
    this.map.addSource('astro-rays', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] }
    });

    this.map.addLayer({
      id: 'astro-rays-line',
      type: 'line',
      source: 'astro-rays',
      paint: {
        'line-color': ['get', 'color'],
        'line-width': 3.5,
        'line-dasharray': [2, 1]
      }
    });
  },

  drawRadiusCircle(lat, lon, radiusKm) {
    if (!this.map.getSource('search-radius')) return;
    const points = 64;
    const coords = [];
    const distanceX = radiusKm / (111.320 * Math.cos(lat * Math.PI / 180));
    const distanceY = radiusKm / 110.574;

    for (let i = 0; i < points; i++) {
      const theta = (i / points) * (2 * Math.PI);
      coords.push([lon + distanceX * Math.cos(theta), lat + distanceY * Math.sin(theta)]);
    }
    coords.push(coords[0]);

    this.map.getSource('search-radius').setData({
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: [coords] }
    });
  },

  showAstroRays(hito, astro, dateStr) {
    UI.showScreen('screen-map');
    const source = this.map.getSource('astro-rays');
    if (!source) return;

    const makeRay = (deg, color, label) => {
      if (deg === null || deg === undefined) return null;
      const rad = deg * Math.PI / 180;
      const distKm = 3.0;
      const dLat = (distKm / 110.574) * Math.cos(rad);
      const dLon = (distKm / (111.320 * Math.cos(hito.lat * Math.PI / 180))) * Math.sin(rad);
      return {
        type: 'Feature',
        properties: { color, label },
        geometry: {
          type: 'LineString',
          coordinates: [[hito.lon, hito.lat], [hito.lon + dLon, hito.lat + dLat]]
        }
      };
    };

    const features = [
      makeRay(astro.sunriseDeg, '#facc15', 'Salida Sol'),
      makeRay(astro.sunsetDeg, '#f97316', 'Puesta Sol'),
      makeRay(astro.moonriseDeg, '#38bdf8', 'Salida Luna'),
      makeRay(astro.moonsetDeg, '#818cf8', 'Puesta Luna')
    ].filter(Boolean);

    source.setData({ type: 'FeatureCollection', features });

    this.map.flyTo({
      center: [hito.lon, hito.lat],
      zoom: 15,
      pitch: 0,
      duration: 900
    });
    this.is3D = false;
    document.getElementById('btn-3d').classList.remove('active');

    document.getElementById('status-msg').innerHTML =
      `🎯 <strong>${dateStr}</strong>: <span style="color:#facc15">━ Sal.Sol</span> <span style="color:#f97316">━ Pue.Sol</span> <span style="color:#38bdf8">━ Sal.Luna</span> <span style="color:#818cf8">━ Pue.Luna</span>`;
  },

  plotHitos(hitos) {
    this.hitoMarkers.forEach(m => m.remove());
    this.hitoMarkers = [];

    hitos.forEach(hito => {
      const wrapper = document.createElement('div');
      wrapper.style.display = 'flex';
      wrapper.style.flexDirection = 'column';
      wrapper.style.alignItems = 'center';
      wrapper.style.cursor = 'pointer';

      const dotColor = hito.category === 'community' ? '#f59e0b' : (hito.category === 'abandoned' ? '#ef4444' : '#3b82f6');

      const label = document.createElement('div');
      label.textContent = hito.name;
      label.style.background = 'rgba(11, 15, 25, 0.9)';
      label.style.color = '#f3f4f6';
      label.style.border = `1px solid ${dotColor}`;
      label.style.borderRadius = '6px';
      label.style.padding = '2px 6px';
      label.style.fontSize = '11px';
      label.style.fontWeight = '700';
      label.style.whiteSpace = 'nowrap';
      label.style.maxWidth = '140px';
      label.style.overflow = 'hidden';
      label.style.textOverflow = 'ellipsis';
      label.style.marginBottom = '3px';
      label.style.boxShadow = '0 2px 6px rgba(0,0,0,0.7)';

      const pin = document.createElement('div');
      pin.style.width = '14px';
      pin.style.height = '14px';
      pin.style.borderRadius = '50%';
      pin.style.background = dotColor;
      pin.style.border = '2px solid #fff';
      pin.style.boxShadow = '0 0 8px rgba(0,0,0,0.8)';

      wrapper.appendChild(label);
      wrapper.appendChild(pin);

      wrapper.addEventListener('click', (e) => {
        e.stopPropagation();
        UI.openDetail(hito);
      });

      const marker = new maplibregl.Marker({ element: wrapper, anchor: 'bottom' })
        .setLngLat([hito.lon, hito.lat])
        .addTo(this.map);

      this.hitoMarkers.push(marker);
    });
  },

  focusHito(hito) {
    UI.showScreen('screen-map');
    this.map.flyTo({
      center: [hito.lon, hito.lat],
      zoom: 16.5,
      pitch: this.is3D ? 55 : 0,
      duration: 900
    });
    document.getElementById('status-msg').textContent = `📍 Mostrando: ${hito.name} (${hito.distance} km)`;
  },

  toggle3D() {
    this.is3D = !this.is3D;
    if (this.map.getSource('terrain-dem')) {
      this.map.setTerrain(this.is3D ? { source: 'terrain-dem', exaggeration: 1.5 } : null);
    }
    this.map.easeTo({ pitch: this.is3D ? 60 : 0, duration: 500 });
    return this.is3D;
  },

  toggleSatellite() {
    this.mapMode = (this.mapMode + 1) % 4;
    const mapEl = document.getElementById('map');

    if (this.map.getLayer('pnoa-layer')) {
      this.map.setLayoutProperty('pnoa-layer', 'visibility', this.mapMode === 0 ? 'visible' : 'none');
    }
    if (this.map.getLayer('ign-labels-layer')) {
      this.map.setLayoutProperty('ign-labels-layer', 'visibility', this.mapMode === 0 ? 'visible' : 'none');
    }
    if (this.map.getLayer('ign-topo-layer')) {
      this.map.setLayoutProperty('ign-topo-layer', 'visibility', this.mapMode === 1 ? 'visible' : 'none');
    }
    if (this.map.getLayer('osm-tiles-layer')) {
      this.map.setLayoutProperty('osm-tiles-layer', 'visibility', (this.mapMode === 2 || this.mapMode === 3) ? 'visible' : 'none');
    }
    if (this.map.getLayer('light-tiles-layer')) {
      this.map.setLayoutProperty('light-tiles-layer', 'visibility', this.mapMode === 3 ? 'visible' : 'none');
    }

    mapEl.classList.toggle('satellite-mode', this.mapMode === 0 || this.mapMode === 1);
    const names = [
      'Satélite PNOA (Máximo Detalle)',
      'Topográfico IGN (Cortijos)',
      'Mapa Noche',
      '🌌 Contaminación Lumínica (Cielos Oscuros)'
    ];
    document.getElementById('status-msg').textContent = `Vista activa: ${names[this.mapMode]}`;
    return this.mapMode === 0;
  },

  flyTo(lat, lon, zoom = 14) {
    this.map.flyTo({ center: [lon, lat], zoom: zoom });
  }
};
