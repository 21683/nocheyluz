const Geocoder = {
  async searchPlace(query) {
    if (!query || query.trim().length < 2) return [];
    const p = 'https:/' + '/';
    const cleanQ = query.trim();

    // 1. Consulta oficial a CartoCiudad (IGN España - encuentra todos los cortijos, haciendas y parajes del mapa topográfico)
    const cartoUrl = `${p}www.cartociudad` + `.es/geocoder/api/geocoder/candidates?q=${encodeURIComponent(cleanQ)}&limit=6`;
    const cartoPromise = fetch(cartoUrl)
      .then(r => r.json())
      .then(list => {
        if (!Array.isArray(list)) return [];
        return list.map(item => ({
          display_name: `🗺️ [IGN] ${item.address || item.name || cleanQ} (${item.muni || item.province || 'España'})`,
          lat: item.lat,
          lon: item.lng || item.lon
        })).filter(i => i.lat && i.lon);
      })
      .catch(() => []);

    // 2. Consulta paralela a OpenStreetMap (Nominatim)
    const osmUrl = `${p}nominatim.openstreetmap` + `.org/search?format=json&q=${encodeURIComponent(cleanQ)}&limit=5&addressdetails=1`;
    const osmPromise = fetch(osmUrl, { headers: { 'Accept-Language': 'es' } })
      .then(r => r.json())
      .catch(() => []);

    const [ignResults, osmResults] = await Promise.all([cartoPromise, osmPromise]);
    return [...ignResults, ...osmResults];
  }
};
