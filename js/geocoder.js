const Geocoder = {
  async searchPlace(query) {
    if (!query || query.trim().length < 2) return [];
    const p = 'https:/' + '/';
    const cleanQ = query.trim();

    // Si el usuario escribe "Hacienda de los Guiris", extraemos también la palabra clave principal ("Guiris") para el topográfico IGN
    const words = cleanQ.split(/\s+/).filter(w => w.length > 3 && !['hacienda', 'cortijo', 'castillo', 'ermita', 'monasterio'].includes(w.toLowerCase()));
    const ignSearchTerm = words.length > 0 ? words[words.length - 1] : cleanQ;

    // 1. Nomenclátor Geográfico Oficial del IGN España (el que saca [IGN] de los mapas topográficos)
    const ignUrl = `${p}www.ign` + `.es/wfs-inspire/ngbe?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=gn:NamedPlace&COUNT=10&OUTPUTFORMAT=application/json&CQL_FILTER=spelling%20ILIKE%20'%25${encodeURIComponent(ignSearchTerm)}%25'`;
    const ignPromise = fetch(ignUrl)
      .then(r => r.json())
      .then(data => {
        if (!data.features) return [];
        return data.features.map(f => {
          const coords = f.geometry && f.geometry.coordinates;
          const props = f.properties || {};
          const title = props.spelling || ignSearchTerm;
          const muni = props.municipality || props.province || 'Topográfico IGN';
          return {
            display_name: `🗺️ [IGN] ${title} (${muni})`,
            lat: coords ? coords[1] : null,
            lon: coords ? coords[0] : null
          };
        }).filter(item => item.lat && item.lon);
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
