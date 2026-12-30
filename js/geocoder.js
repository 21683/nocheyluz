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

    // 2. Búsqueda directa en OpenStreetMap / Overpass en un radio de 80 km alrededor de tu mapa (caza cortijos, haciendas y conventos aunque Nominatim los ignore)
    const overpassPromise = this.searchOverpassByName(cleanQ, center.lat, center.lng);

    // 3. Nominatim limitado estrictamente a ESPAÑA (countrycodes=es)
    const osmUrl = `${p}nominatim.openstreetmap` + `.org/search?format=json&countrycodes=es&q=${encodeURIComponent(cleanQ)}&limit=6&addressdetails=1`;
    const osmPromise = fetch(osmUrl, { headers: { 'Accept-Language': 'es' } })
      .then(r => r.json())
      .catch(() => []);

    const [localMatches, osmResults] = await Promise.all([overpassPromise, osmPromise]);

    const combined = [...localMatches];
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

  async searchOverpassByName(cleanQ, centerLat, centerLon) {
    try {
      // Extraer palabra clave principal (ej. de "hacienda los guiris" saca "guiris")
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
          display_name: `📍 ${name} (a ${dist} km de tu vista)`,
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
