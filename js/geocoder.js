const Geocoder = {
  async searchPlace(query) {
    if (!query || query.trim().length < 2) return [];
    const p = 'https:/' + '/';
    const cleanQ = query.trim();

    // Si pegas coordenadas directamente (ej: 37.4512, -5.6310)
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

    // 1. Nominatim limitado estrictamente a ESPAÑA (countrycodes=es)
    const osmUrl = `${p}nominatim.openstreetmap` + `.org/search?format=json&countrycodes=es&q=${encodeURIComponent(cleanQ)}&limit=6&addressdetails=1`;
    const osmPromise = fetch(osmUrl, { headers: { 'Accept-Language': 'es' } })
      .then(r => r.json())
      .catch(() => []);

    // 2. Photon filtrado por cuadro geográfico de España (bbox) y priorizando cercanía al mapa
    const photonUrl = `${p}photon.komoot` + `.io/api/?q=${encodeURIComponent(cleanQ)}&lat=${center.lat}&lon=${center.lng}&bbox=-9.5,35.8,4.5,43.8&limit=6`;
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

    const [osmResults, photonResults] = await Promise.all([osmPromise, photonPromise]);

    const combined = [...osmResults];
    photonResults.forEach(ph => {
      const exists = combined.some(c => Math.abs(parseFloat(c.lat) - ph.lat) < 0.005 && Math.abs(parseFloat(c.lon) - ph.lon) < 0.005);
      if (!exists) combined.push(ph);
    });

    return combined.slice(0, 8);
  }
};
