const Geocoder = {
  async searchPlace(query) {
    if (!query || query.trim().length < 2) return [];
    const p = 'https:/' + '/';
    const cleanQ = query.trim();

    // 1. Si pegas coordenadas directamente (ej: 37.4512, -5.6310)
    const coordMatch = cleanQ.match(/^(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)$/);
    if (coordMatch) {
      return [{
        display_name: `📍 Coordenadas exactas (${coordMatch[1]}, ${coordMatch[2]})`,
        lat: parseFloat(coordMatch[1]),
        lon: parseFloat(coordMatch[2])
      }];
    }

    const center = (typeof MapController !== 'undefined' && MapController.map)
      ? MapController.map.getCenter()
      : { lat: 37.47, lng: -5.64 };

    // 2. Servicio Oficial JSONP del IGN España (CartoCiudad - cero bloqueos CORS en navegador y móvil)
    const ignPromise = this.searchIGNJsonp(cleanQ, center);

    // 3. Overpass por nombre en 80 km alrededor de tu mapa
    const overpassPromise = this.searchOverpassByName(cleanQ, center.lat, center.lng);

    // 4. Nominatim limitado estrictamente a ESPAÑA
    const osmUrl = `${p}nominatim.openstreetmap` + `.org/search?format=json&countrycodes=es&q=${encodeURIComponent(cleanQ)}&limit=5&addressdetails=1`;
    const osmPromise = fetch(osmUrl, { headers: { 'Accept-Language': 'es' } })
      .then(r => r.json())
      .catch(() => []);

    const [ignResults, localMatches, osmResults] = await Promise.all([ignPromise, overpassPromise, osmPromise]);

    const combined = [...ignResults, ...localMatches];
    osmResults.forEach(osm => {
      const oLat = parseFloat(osm.lat);
      const oLon = parseFloat(osm.lon);
      const exists = combined.some(c => Math.abs(c.lat - oLat) < 0.005 && Math.abs(c.lon - oLon) < 0.005);
      if (!exists) {
        combined.push({
          display_name: osm.display_name,
          lat: oLat,
          lon: oLon
        });
      }
    });

    return combined.slice(0, 8);
  },

  searchIGNJsonp(cleanQ, center) {
    return new Promise((resolve) => {
      const p = 'https:/' + '/';
      const cbName = 'ignCb_' + Math.floor(Math.random() * 1000000);
      const script = document.createElement('script');

      const timer = setTimeout(() => {
        delete window[cbName];
        if (script.parentNode) script.parentNode.removeChild(script);
        resolve([]);
      }, 6000);

      window[cbName] = (data) => {
        clearTimeout(timer);
        delete window[cbName];
        if (script.parentNode) script.parentNode.removeChild(script);

        if (!Array.isArray(data)) return resolve([]);

        const mapped = data.map(item => {
          const lat = parseFloat(item.lat);
          const lon = parseFloat(item.lng || item.lon);
          const title = item.address || item.name || cleanQ;
          const muni = item.muni || item.province || 'España';
          const dist = (!isNaN(lat) && !isNaN(lon) && typeof Search !== 'undefined')
            ? Search.calcDistanceKm(center.lat, center.lng, lat, lon)
            : 9999;

          return {
            display_name: `🗺️ [IGN] ${title} (${muni}) — ${dist} km`,
            lat: lat,
            lon: lon,
            dist: dist
          };
        })
        .filter(i => !isNaN(i.lat) && !isNaN(i.lon))
        .sort((a, b) => a.dist - b.dist)
        .slice(0, 6);

        resolve(mapped);
      };

      script.src = `${p}www.cartociudad` + `.es/geocoder/api/geocoder/candidatesJsonp?q=${encodeURIComponent(cleanQ)}&limit=15&callback=${cbName}`;
      script.onerror = () => {
        clearTimeout(timer);
        delete window[cbName];
        resolve([]);
      };
      document.body.appendChild(script);
    });
  },

  async searchOverpassByName(cleanQ, centerLat, centerLon) {
    try {
      const words = cleanQ.split(/\s+/).filter(w => w.length > 3 && !['hacienda', 'cortijo', 'castillo', 'ermita', 'monasterio', 'convento', 'ruinas', 'casa'].includes(w.toLowerCase()));
      const term = words.length > 0 ? words[words.length - 1] : cleanQ;

      const q = `
        [out:json][timeout:15];
        nwr["name"~"${term}",i](around:80000,${centerLat},${centerLon});
        out center 10;
      `;
      const res = await fetch(CONFIG.overpassUrl, {
        method: 'POST',
        body: 'data=' + encodeURIComponent(q)
      });
      const data = await res.json();
      if (!data.elements) return [];

      return data.elements.map(el => {
        const lat = el.lat || (el.center && el.center.lat);
        const lon = el.lon || (el.center && el.center.lon);
        const name = (el.tags && (el.tags.name || el.tags['name:es'])) || term;
        const dist = (lat && lon && typeof Search !== 'undefined')
          ? Search.calcDistanceKm(centerLat, centerLon, lat, lon)
          : 0;
        return {
          display_name: `📍 ${name} (${dist} km)`,
          lat: lat,
          lon: lon,
          dist: dist
        };
      })
      .filter(i => i.lat && i.lon)
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 5);
    } catch {
      return [];
    }
  }
};
