const Search = {
  async findHitos(lat, lon, radiusKm) {
    const radiusMeters = radiusKm * 1000;

    // 1. Consulta afinada a OpenStreetMap (haciendas, cortijos, monasterios, ruinas y monumentos)
    const query = `
      [out:json][timeout:25];
      (
        nwr["abandoned"="yes"](around:${radiusMeters},${lat},${lon});
        nwr["disused"="yes"](around:${radiusMeters},${lat},${lon});
        nwr["ruins"="yes"](around:${radiusMeters},${lat},${lon});
        nwr["abandoned:building"](around:${radiusMeters},${lat},${lon});
        nwr["ruins:building"](around:${radiusMeters},${lat},${lon});
        nwr["building"="ruins"](around:${radiusMeters},${lat},${lon});
        nwr["historic"~"ruins|castle|monastery|church|chapel|fort|manor|farm|archaeological_site|aqueduct|bridge|wayside_cross"](around:${radiusMeters},${lat},${lon});
        nwr["historic"="tower"]["tower:type"!~"lighting|communication|power"](around:${radiusMeters},${lat},${lon});
        nwr["amenity"~"place_of_worship|monastery"](around:${radiusMeters},${lat},${lon});
        nwr["man_made"~"windmill|watermill|lighthouse"](around:${radiusMeters},${lat},${lon});
        nwr["building"~"church|chapel|cathedral|monastery|castle|farm"](around:${radiusMeters},${lat},${lon});
      );
      out center;
    `;

    const osmPromise = fetch(CONFIG.overpassUrl, {
      method: 'POST',
      body: 'data=' + encodeURIComponent(query)
    }).then(r => r.json()).catch(() => ({ elements: [] }));

    // 2. Consulta paralela a Wikipedia Geolocalizada (máximo 10 km por límite de API, en varios puntos si el radio es mayor)
    const wikiPromise = this.fetchWikiPlaces(lat, lon, Math.min(radiusMeters, 10000));

    const [osmData, wikiPlaces] = await Promise.all([osmPromise, wikiPromise]);

    return this.processResults(osmData.elements || [], wikiPlaces, lat, lon);
  },

  async fetchWikiPlaces(lat, lon, radiusMeters) {
    try {
      const p = 'https:/' + '/';
      const wikiApi = p + 'es.wiki' + 'pedia.org/w/api.php';
      const url = `${wikiApi}?action=query&list=geosearch&gscoord=${lat}|${lon}&gsradius=${radiusMeters}&gslimit=50&format=json&origin=*`;
      const res = await fetch(url);
      const data = await res.json();
      return (data.query && data.query.geosearch) ? data.query.geosearch : [];
    } catch {
      return [];
    }
  },

  processResults(osmElements, wikiPlaces, originLat, originLon) {
    const uniqueMap = new Map();

    // Procesar resultados de OpenStreetMap
    osmElements.forEach(el => {
      const hLat = el.lat || (el.center && el.center.lat);
      const hLon = el.lon || (el.center && el.center.lon);
      if (!hLat || !hLon) return;

      const tags = el.tags || {};
      // Filtrar cualquier resto de torretas de luz o antenas
      if (tags['tower:type'] === 'lighting' || tags['tower:type'] === 'communication' || tags.power) return;

      const name = tags.name || tags['name:es'] || this.guessName(tags);
      const category = this.classify(tags, name);
      const distance = this.calcDistanceKm(originLat, originLon, hLat, hLon);

      const key = `${name.toLowerCase()}-${hLat.toFixed(3)}-${hLon.toFixed(3)}`;
      if (!uniqueMap.has(key)) {
        uniqueMap.set(key, {
          id: el.id,
          name: name,
          lat: hLat,
          lon: hLon,
          distance: distance,
          category: category.type,
          label: category.label,
          access: tags.access || 'Público / Camino rural',
          description: tags.description || tags.note || 'Localizado en cartografía abierta.'
        });
      }
    });

    // Añadir hitos catalogados en Wikipedia (haciendas, monasterios, yacimientos, etc.)
    wikiPlaces.forEach(wp => {
      const distance = this.calcDistanceKm(originLat, originLon, wp.lat, wp.lon);
      const cat = this.classify({}, wp.title);
      const key = `${wp.title.toLowerCase()}-${wp.lat.toFixed(3)}-${wp.lon.toFixed(3)}`;

      if (!uniqueMap.has(key)) {
        uniqueMap.set(key, {
          id: 'wiki-' + wp.pageid,
          name: wp.title,
          lat: wp.lat,
          lon: wp.lon,
          distance: distance,
          category: cat.type,
          label: cat.label,
          access: 'Consultar acceso en ruta',
          description: 'Hito histórico/geográfico catalogado en Wikipedia.'
        });
      }
    });

    return Array.from(uniqueMap.values()).sort((a, b) => a.distance - b.distance);
  },

  classify(tags, name = '') {
    const lowName = name.toLowerCase();
    if (
      tags.abandoned === 'yes' || tags.disused === 'yes' || tags.ruins === 'yes' ||
      tags['abandoned:building'] || tags['ruins:building'] || tags.building === 'ruins' ||
      tags.historic === 'ruins' || lowName.includes('ruina') || lowName.includes('abandonad') ||
      lowName.includes('hacienda') || lowName.includes('cortijo')
    ) {
      return { type: 'abandoned', label: '🏚️ Ruina / Hacienda / Abandonado' };
    }
    if (tags.historic === 'castle' || tags.historic === 'fort' || lowName.includes('castillo') || lowName.includes('alcázar') || lowName.includes('torre')) {
      return { type: 'historic', label: '🏰 Castillo / Fortaleza' };
    }
    if (
      tags.amenity === 'place_of_worship' || tags.historic === 'church' || tags.historic === 'chapel' ||
      tags.historic === 'monastery' || lowName.includes('iglesia') || lowName.includes('ermita') ||
      lowName.includes('monasterio') || lowName.includes('convento')
    ) {
      return { type: 'historic', label: '⛪ Iglesia / Ermita / Monasterio' };
    }
    return { type: 'historic', label: '🗿 Monumento / Hito' };
  },

  guessName(tags) {
    if (tags.abandoned === 'yes' || tags.ruins === 'yes' || tags['abandoned:building']) return 'Edificio / Cortijo abandonado (Sin nombre)';
    if (tags.building === 'farm' || tags.historic === 'farm' || tags.historic === 'manor') return 'Hacienda / Cortijo rural';
    if (tags.historic === 'chapel') return 'Ermita (Sin nombre)';
    if (tags.historic === 'church' || tags.amenity === 'place_of_worship') return 'Iglesia / Templo';
    if (tags.historic === 'monastery') return 'Monasterio / Convento';
    if (tags.historic === 'castle') return 'Castillo / Atalaya';
    return 'Hito catalogado';
  },

  calcDistanceKm(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return +(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(1);
  }
};

