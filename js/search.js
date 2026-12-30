const Search = {
  async findHitos(lat, lon, radiusKm) {
    const radiusMeters = radiusKm * 1000;

    // Consulta optimizada y rápida a OpenStreetMap (evita timeouts en radios grandes)
    const query = `
      [out:json][timeout:25];
      (
        nwr["abandoned"="yes"]["building"!~"house|residential|apartments|garage"](around:${radiusMeters},${lat},${lon});
        nwr["disused"="yes"]["building"!~"house|residential|apartments|garage"](around:${radiusMeters},${lat},${lon});
        nwr["ruins"="yes"]["historic"!="archaeological_site"](around:${radiusMeters},${lat},${lon});
        nwr["abandoned:building"]["abandoned:building"!~"house|residential"](around:${radiusMeters},${lat},${lon});
        nwr["building"="ruins"](around:${radiusMeters},${lat},${lon});
        nwr["historic"~"^(ruins|castle|monastery|church|chapel|fort|manor|aqueduct|bridge)$"](around:${radiusMeters},${lat},${lon});
        nwr["historic"="tower"]["tower:type"!~"lighting|communication|power"](around:${radiusMeters},${lat},${lon});
        nwr["amenity"~"^(place_of_worship|monastery)$"](around:${radiusMeters},${lat},${lon});
        nwr["man_made"~"^(windmill|watermill|lighthouse|chimney)$"](around:${radiusMeters},${lat},${lon});
        nwr["name"~"Castillo|Monasterio|Hacienda|Cortijo|Ermita|Convento|Torre|Atalaya|Ruina|Molino|Bodega|Fábrica|Acueducto|Santuario|Alhonoz|Frailes",i](around:${radiusMeters},${lat},${lon});
      );
      out center tags;
    `;

    const osmPromise = fetch(CONFIG.overpassUrl, {
      method: 'POST',
      body: 'data=' + encodeURIComponent(query)
    }).then(r => {
      if (!r.ok) throw new Error('Overpass ocupado');
      return r.json();
    }).catch(() => ({ elements: [] }));

    // Consulta paralela a Wikipedia Geolocalizada (rápida y fiable)
    const wikiPromise = this.fetchWikiGeo(lat, lon, Math.min(radiusMeters, 10000));

    const [osmData, wikiPlaces] = await Promise.all([osmPromise, wikiPromise]);

    return this.processResults(osmData.elements || [], wikiPlaces, lat, lon);
  },

  async fetchWikiGeo(lat, lon, radiusMeters) {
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
    const candidates = [];

    osmElements.forEach(el => {
      const hLat = el.lat || (el.center && el.center.lat);
      const hLon = el.lon || (el.center && el.center.lon);
      if (!hLat || !hLon) return;

      const tags = el.tags || {};

      // Excluir ruido urbano, tumbas, necrópolis, yacimientos rasos y antenas
      if (
        tags.power || tags['tower:type'] === 'lighting' || tags['tower:type'] === 'communication' ||
        tags.historic === 'archaeological_site' || tags.historic === 'tomb' || tags.historic === 'wayside_cross' ||
        tags.cemetery || tags.landuse === 'cemetery' || tags.landuse === 'residential' ||
        tags.amenity === 'parking' || tags.shop
      ) return;

      const name = tags.name || tags['name:es'] || this.guessName(tags);
      if (!name || name === 'Hito catalogado') return;

      const lowName = name.toLowerCase();
      if (
        lowName.includes('tumba') || lowName.includes('necrópolis') || lowName.includes('yacimiento') ||
        lowName.includes('canterones') || lowName.includes('castellares') || lowName.includes('villa romana') ||
        lowName.includes('cementerio') || lowName.includes('tanatorio')
      ) return;

      const category = this.classify(tags, name);
      const distance = this.calcDistanceKm(originLat, originLon, hLat, hLon);
      const rawDesc = tags.description || tags.note || (tags.heritage ? 'Bien patrimonial catalogado.' : 'Estructura localizada en cartografía abierta.');

      candidates.push({
        id: el.id,
        name: name,
        lat: hLat,
        lon: hLon,
        distance: distance,
        category: category.type,
        label: category.label,
        locality: tags['addr:city'] || tags['addr:town'] || tags['addr:village'] || 'Entorno rural / municipio cercano',
        elevation: tags.ele ? `${tags.ele} m` : 'Ver relieve en mapa',
        access: this.formatAccess(tags),
        description: rawDesc
      });
    });

    wikiPlaces.forEach(wp => {
      const lowName = wp.title.toLowerCase();
      if (
        lowName.includes('tumba') || lowName.includes('necrópolis') || lowName.includes('yacimiento') ||
        lowName.includes('canterones') || lowName.includes('castellares') || lowName.includes('museo') ||
        lowName.includes('ayuntamiento') || lowName.includes('estación de')
      ) return;

      const distance = this.calcDistanceKm(originLat, originLon, wp.lat, wp.lon);
      const cat = this.classify({}, wp.title);

      candidates.push({
        id: 'wiki-' + wp.pageid,
        name: wp.title,
        lat: wp.lat,
        lon: wp.lon,
        distance: distance,
        category: cat.type,
        label: cat.label,
        locality: 'Documentado en Wikipedia',
        elevation: 'Ver relieve en mapa',
        access: 'Comprobar acceso por camino en vista Satélite PNOA',
        description: 'Monumento o enclave documentado.'
      });
    });

    // Ordenar por distancia y agrupar puntos a menos de 150m para evitar duplicados
    candidates.sort((a, b) => a.distance - b.distance);
    const filtered = [];

    candidates.forEach(item => {
      const tooClose = filtered.some(existing =>
        this.calcDistanceKm(existing.lat, existing.lon, item.lat, item.lon) < 0.15
      );
      if (!tooClose) filtered.push(item);
    });

    return filtered;
  },

  formatAccess(tags) {
    if (tags.access === 'private' || tags.access === 'no') return '⚠️ Acceso privado / restringido (ver desde exterior)';
    if (tags.surface === 'unpaved' || tags.surface === 'dirt' || tags.highway === 'track') return '🚙 Acceso por carril de tierra / pista rural';
    if (tags.access === 'yes' || tags.access === 'permissive') return '✅ Acceso libre / público';
    return '🛣️ Comprobar último tramo en vista Satélite PNOA';
  },

  classify(tags, name = '') {
    const lowName = name.toLowerCase();
    if (
      tags.abandoned === 'yes' || tags.disused === 'yes' || tags.ruins === 'yes' ||
      tags['abandoned:building'] || tags['ruins:building'] || tags.building === 'ruins' ||
      tags.historic === 'ruins' || lowName.includes('ruina') || lowName.includes('abandonad') ||
      lowName.includes('hacienda') || lowName.includes('cortijo') || lowName.includes('fábrica') || lowName.includes('molino')
    ) {
      return { type: 'abandoned', label: '🏚️ Ruina / Hacienda / Cortijo' };
    }
    if (tags.historic === 'castle' || tags.historic === 'fort' || lowName.includes('castillo') || lowName.includes('alcázar') || lowName.includes('torre') || lowName.includes('atalaya')) {
      return { type: 'historic', label: '🏰 Castillo / Fortaleza' };
    }
    if (
      tags.amenity === 'place_of_worship' || tags.historic === 'church' || tags.historic === 'chapel' ||
      tags.historic === 'monastery' || lowName.includes('iglesia') || lowName.includes('ermita') ||
      lowName.includes('monasterio') || lowName.includes('convento') || lowName.includes('frailes')
    ) {
      return { type: 'historic', label: '⛪ Iglesia / Ermita / Monasterio' };
    }
    return { type: 'historic', label: '🗿 Monumento / Estructura' };
  },

  guessName(tags) {
    if (tags.abandoned === 'yes' || tags.ruins === 'yes' || tags['abandoned:building']) return 'Edificio / Ruina abandonada';
    if (tags.historic === 'chapel') return 'Ermita';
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
