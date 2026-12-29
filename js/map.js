const MapController = {
  map: null,
  pinMarker: null,
  hitoMarkers: [],
  currentPin: null,
  is3D: true,
  mapMode: 0, // 0: Satélite PNOA Híbrido, 1: Topográfico IGN, 2: Mapa Noche

  init() {
    this.map = new maplibregl.Map({
      container: 'map',
      style: CONFIG.mapStyle,
      center: CONFIG.defaultCenter,
      zoom: CONFIG.defaultZoom,
      pitch: 50,
      bearing: 0
    });

    this.map.on('load', () => {
      document.getElementById('map').classList.add('satellite-mode');
      this.setupRadiusLayer();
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
      paint: {
        'fill-color': '#f59e0b',
        'fill-opacity': 0.14
      }
    });

    this.map.addLayer({
      id: 'search-radius-line',
      type: 'line',
      source: 'search-radius',
      paint: {
        'line-color': '#f59e0b',
        'line-width': 2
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

  plotHitos(hitos) {
    this.hitoMarkers.forEach(m => m.remove());
    this.hitoMarkers = [];

    hitos.forEach(hito => {
      const color = hito.category === 'community' ? '#f59e0b' : (hito.category === 'abandoned' ? '#ef4444' : '#3b82f6');
      const marker = new maplibregl.Marker({ color, scale: 0.78 })
        .setLngLat([hito.lon, hito.lat])
        .addTo(this.map);

      marker.getElement().addEventListener('click', (e) => {
        e.stopPropagation();
        UI.openDetail(hito);
      });

      this.hitoMarkers.push(marker);
    });
  },

  toggle3D() {
    this.is3D = !this.is3D;
    this.map.easeTo({ pitch: this.is3D ? 55 : 0, duration: 500 });
    return this.is3D;
  },

  toggleSatellite() {
    this.mapMode = (this.mapMode + 1) % 3;
    const mapEl = document.getElementById('map');

    this.map.setLayoutProperty('pnoa-layer', 'visibility', this.mapMode === 0 ? 'visible' : 'none');
    this.map.setLayoutProperty('ign-labels-layer', 'visibility', this.mapMode === 0 ? 'visible' : 'none');
    this.map.setLayoutProperty('ign-topo-layer', 'visibility', this.mapMode === 1 ? 'visible' : 'none');
    this.map.setLayoutProperty('osm-tiles-layer', 'visibility', this.mapMode === 2 ? 'visible' : 'none');

    mapEl.classList.toggle('satellite-mode', this.mapMode !== 2);
    const names = ['Satélite PNOA (Máximo Detalle)', 'Topográfico IGN (Cortijos)', 'Mapa Noche'];
    document.getElementById('status-msg').textContent = `Vista activa: ${names[this.mapMode]}`;
    return this.mapMode === 0;
  },

  flyTo(lat, lon, zoom = 14) {
    this.map.flyTo({ center: [lon, lat], zoom: zoom });
  }
};
