const Geocoder = {
  async searchPlace(query) {
    if (!query || query.trim().length < 2) return [];
    const p = 'https:/' + '/';
    const cleanQ = query.trim();

    // Si el usuario pega coordenadas directamente (ej: 37.4512, -5.6310)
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

    // 1. Photon API (indexa topónimos rurales, cortijos, haciendas y ermitas priorizando la zona donde miras en el mapa)
    const photonUrl = `${p}photon.komoot` + `.io/api/?q=${encodeURIComponent(cleanQ)}&lat=${center.lat}&lon=${center.lng}&limit=6`;
    const photonPromise = fetch(photonUrl)
      .then(r => r.json())
      .then(data => {
        if (!data.features) return [];
        return data.features.map(f => {
          const coords = f.geometry.coordinates;
          const pr = f.properties || {};
          const parts = [pr.name, pr.locality || pr.city || pr.county, pr.state].filter(Boolean);
          return {
            display_name: `🗺️ ${parts.join(', ')}`,
            lat: coords[1],
            lon: coords[0]
          };
        });
      })
      .catch(() => []);

    // 2. Nominatim (OpenStreetMap)
    const osmUrl = `${p}nominatim.openstreetmap` + `.org/search?format=json&q=${encodeURIComponent(cleanQ)}&limit=5&addressdetails=1`;
    const osmPromise = fetch(osmUrl, { headers: { 'Accept-Language': 'es' } })
      .then(r => r.json())
      .catch(() => []);

    const [photonResults, osmResults] = await Promise.all([photonPromise, osmPromise]);

    // Combinar evitando duplicados muy cercanos
    const combined = [...photonResults];
    osmResults.forEach(osm => {
      const oLat = parseFloat(osm.lat);
      const oLon = parseFloat(osm.lon);
      const exists = combined.some(c => Math.abs(c.lat - oLat) < 0.005 && Math.abs(c.lon - oLon) < 0.005);
      if (!exists) combined.push(osm);
    });

    return combined.slice(0, 8);
  }
};
