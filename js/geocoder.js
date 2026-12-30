const Geocoder = {
  async searchPlace(query) {
    if (!query || query.trim().length < 2) return [];
    const p = 'https:/' + '/';
    const cleanQ = query.trim();

    // Extraer palabra clave si empieza por Hacienda, Cortijo, Castillo, etc.
    const words = cleanQ.split(/\s+/).filter(w => w.length > 3 && !['hacienda', 'cortijo', 'castillo', 'ermita', 'monasterio', 'convento', 'ruinas'].includes(w.toLowerCase()));
    const ignSearchTerm = words.length > 0 ? words[words.length - 1] : cleanQ;

    // 1. Nomenclátor Geográfico Oficial del IGN España (pedimos 35 y ordenamos por cercanía al mapa actual)
    const ignUrl = `${p}www.ign` + `.es/wfs-inspire/ngbe?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=gn:NamedPlace&COUNT=35&OUTPUTFORMAT=application/json&CQL_FILTER=spelling%20ILIKE%20'%25${encodeURIComponent(ignSearchTerm)}%25'`;
    const ignPromise = fetch(ignUrl)
      .then(r => r.json())
      .then(data => {
        if (!data.features) return [];
        const center = (typeof MapController !== 'undefined' && MapController.map)
          ? MapController.map.getCenter()
          : { lat: 37.47, lng: -5.64 };

        return data.features.map(f => {
          const coords = f.geometry && f.geometry.coordinates;
          const props = f.properties || {};
          const title = props.spelling || ignSearchTerm;
          const muni = props.municipality || props.province || 'Topográfico IGN';
          const lat = coords ? coords[1] : null;
          const lon = coords ? coords[0] : null;
          const dist = (lat && lon && typeof Search !== 'undefined')
            ? Search.calcDistanceKm(center.lat, center.lng, lat, lon)
            : 9999;

          return {
            display_name: `🗺️ [IGN] ${title} (${muni})`,
            lat: lat,
            lon: lon,
            dist: dist
          };
        })
        .filter(item => item.lat && item.lon)
        .sort((a, b) => a.dist - b.dist)
        .slice(0, 6);
      })
      .catch(() => []);

    // 2. OpenStreetMap (Nominatim)
    const osmUrl = `${p}nominatim.openstreetmap` + `.org/search?format=json&q=${encodeURIComponent(cleanQ)}&limit=5&addressdetails=1`;
    const osmPromise = fetch(osmUrl, { headers: { 'Accept-Language': 'es' } })
      .then(r => r.json())
      .catch(() => []);

    const [ignResults, osmResults] = await Promise.all([ignPromise, osmPromise]);
    return [...ignResults, ...osmResults];
  }
};
