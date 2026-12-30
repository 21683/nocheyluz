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

    // 1. Nomenclátor Geográfico Nacional (IGN España) con puente CORS para funcionar en PC y móvil
    const ignPromise = this.searchIGN(cleanQ, center);

    // 2. Nominatim limitado estrictamente a ESPAÑA (countrycodes=es)
    const osmUrl = `${p}nominatim.openstreetmap` + `.org/search?format=json&countrycodes=es&q=${encodeURIComponent(cleanQ)}&limit=5&addressdetails=1`;
    const osmPromise = fetch(osmUrl, { headers: { 'Accept-Language': 'es' } })
      .then(r => r.json())
      .catch(() => []);

    const [ignResults, osmResults] = await Promise.all([ignPromise, osmPromise]);

    const combined = [...ignResults];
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

  async searchIGN(cleanQ, center) {
    try {
      const p = 'https:/' + '/';
      const words = cleanQ.split(/\s+/).filter(w => w.length > 3 && !['hacienda', 'cortijo', 'castillo', 'ermita', 'monasterio', 'convento', 'ruinas'].includes(w.toLowerCase()));
      const term = words.length > 0 ? words[words.length - 1] : cleanQ;

      const xmlFilter = `<Filter><PropertyIsLike wildCard="*" singleChar="." escape="!"><PropertyName>gn:name/gn:GeographicalName/gn:spelling/gn:SpellingOfName/gn:text</PropertyName><Literal>*${term}*</Literal></PropertyIsLike></Filter>`;
      const rawIgnUrl = `${p}www.ign` + `.es/wfs-inspire/ngbe?SERVICE=WFS&VERSION=1.1.0&REQUEST=GetFeature&TYPENAME=gn:NamedPlace&MAXFEATURES=40&FILTER=${encodeURIComponent(xmlFilter)}`;

      // Puente CORS público para evitar bloqueos en navegador/móvil
      const proxyUrl = `${p}api.allorigins` + `.win/raw?url=${encodeURIComponent(rawIgnUrl)}`;

      const res = await fetch(proxyUrl);
      const xmlText = await res.text();
      const parser = new DOMParser();
      const xmlDoc = parser.parseFromString(xmlText, 'text/xml');

      const members = Array.from(xmlDoc.getElementsByTagNameNS('*', 'NamedPlace'));
      const results = [];

      members.forEach(node => {
        const textNode = node.getElementsByTagNameNS('*', 'text')[0];
        const posNode = node.getElementsByTagNameNS('*', 'pos')[0];
        if (!textNode || !posNode) return;

        const name = textNode.textContent.trim();
        const coords = posNode.textContent.trim().split(/\s+/);
        const lat = parseFloat(coords[0]);
        const lon = parseFloat(coords[1]);
        if (isNaN(lat) || isNaN(lon)) return;

        const dist = (typeof Search !== 'undefined')
          ? Search.calcDistanceKm(center.lat, center.lng, lat, lon)
          : 9999;

        results.push({
          display_name: `🗺️ [IGN Topográfico] ${name} (a ${dist} km)`,
          lat: lat,
          lon: lon,
          dist: dist
        });
      });

      return results.sort((a, b) => a.dist - b.dist).slice(0, 6);
    } catch (e) {
      console.warn('Error leyendo IGN:', e);
      return [];
    }
  }
};

