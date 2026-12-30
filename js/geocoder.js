const Geocoder = {
  async searchPlace(query) {
    if (!query || query.trim().length < 2) return [];
    const p = 'https:/' + '/';

    // 1. Consulta a OpenStreetMap (Nominatim)
    const osmUrl = `${p}nominatim.openstreetmap` + `.org/search?format=json&q=${encodeURIComponent(query)}&limit=5&addressdetails=1`;
    const osmPromise = fetch(osmUrl, { headers: { 'Accept-Language': 'es' } })
      .then(r => r.json())
      .catch(() => []);

    // 2. Consulta paralela al Nomenclátor Oficial del IGN España (Saca cortijos, haciendas y topónimos del mapa topográfico)
    const ignUrl = `${p}www.ign` + `.es/wfs-inspire/ngbe?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=gn:NamedPlace&COUNT=8&OUTPUTFORMAT=application/json&CQL_FILTER=spelling%20ILIKE%20'%25${encodeURIComponent(query.trim())}%25'`;
    const ignPromise = fetch(ignUrl)
      .then(r => r.json())
      .then(data => {
        if (!data.features) return [];
        return data.features.map(f => {
          const coords = f.geometry && f.geometry.coordinates;
          const props = f.properties || {};
          const title = props.spelling || query;
          const muni = props.municipality || props.province || 'España (Topográfico IGN)';
          return {
            display_name: `🗺️ [IGN] ${title} (${muni})`,
            lat: coords ? coords[1] : null,
            lon: coords ? coords[0] : null
          };
        }).filter(item => item.lat && item.lon);
      })
      .catch(() => []);

    const [osmResults, ignResults] = await Promise.all([osmPromise, ignPromise]);
    return [...ignResults, ...osmResults];
  }
};
