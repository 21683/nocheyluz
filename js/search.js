const Search = {
  async findHitos(lat, lon, radiusKm) {
    const radiusMeters = radiusKm * 1000;

    // Recuperamos historic~"building|yes" y disused:amenity para cazar edificios históricos como el Convento de los Frailes
    const query = `
      [out:json][timeout:25];
      (
        nwr["abandoned"="yes"]["highway"!~"."]["railway"!~"."]["landuse"!~"."]["natural"!~"."]["building"!~"house|residential|apartments|garage"](around:${radiusMeters},${lat},${lon});
        nwr["disused"="yes"]["highway"!~"."]["railway"!~"."]["landuse"!~"."]["natural"!~"."]["building"!~"house|residential|apartments|garage"](around:${radiusMeters},${lat},${lon});
        nwr["ruins"="yes"]["historic"!="archaeological_site"]["highway"!~"."]["natural"!~"."](around:${radiusMeters},${lat},${lon});
        nwr["abandoned:building"]["abandoned:building"!~"house|residential"](around:${radiusMeters},${lat},${lon});
        nwr["disused:amenity"](around:${radiusMeters},${lat},${lon});
        nwr["building"~"ruins|monastery|chapel|castle"](around:${radiusMeters},${lat},${lon});
        nwr["landuse"="religious"](around:${radiusMeters},${lat},${lon});
        nwr["railway"~"abandoned|disused"]["building"!~""](around:${radiusMeters},${lat},${lon});
        nwr["historic"~"ruins|castle|monastery|church|chapel|fort|manor|aqueduct|bridge|building|yes"](around:${radiusMeters},${lat},${lon});
        nwr["historic"="tower"]["tower:type"!~"lighting|communication|power"](around:${radiusMeters},${lat},${lon});
        nwr["amenity"~"place_of_worship|monastery"](around:${radiusMeters},${lat},${lon});
        nwr["man_made"~"windmill|watermill|lighthouse|chimney"](around:${radiusMeters},${lat},${lon});
        nw["name"~"Castillo|Alcázar|Monasterio|Hacienda|Cortijo|Ermita|Convento|Ruina|Molino|Bodega|Fábrica|Acueducto|Santuario|Alhonoz|Frailes|Guiris|Güiris",i]["highway"!~"."]["railway"!~"."]["landuse"!~"."]["natural"!~"."]["waterway"!~"."]["boundary"!~"."]["place"!~"."]["amenity"!="fuel"](around:${radiusMeters},${lat},${lon});
      );
      out center tags;
    `;

    const osmPromise = fetch(CONFIG.overpassUrl, {
      method: 'POST',
      body: 'data=' + encodeURIComponent(query)
    }).then(r => {
      if (!r.ok) throw new Error('Servidor ocupado');
      return r.json();
    }).catch(() => ({ elements: [] }));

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

      if (
        tags.highway || (tags.landuse && tags.landuse !== 'religious') ||
        tags.natural || tags.waterway || tags.boundary || tags.place ||
        (tags.railway && tags.railway !== 'abandoned' && tags.railway !== 'disused') ||
        tags.power || tags['tower:type'] === 'lighting' || tags['tower:type'] === 'communication' ||
        tags.historic === 'archaeological_site' || tags.historic === 'tomb' || tags.historic === 'wayside_cross' ||
        tags.cemetery || tags.shop || tags.tourism === 'hotel' || tags.tourism === 'hostel' ||
        tags.amenity === 'fuel' || tags.amenity === 'parking' || tags.amenity === 'restaurant' ||
        tags.amenity === 'cafe' || tags.amenity === 'bar' || tags.amenity === 'events_venue'
      ) return;

      const name = tags.name || tags['name:es'] || this.guessName(tags);
      if (!name) return;

      const lowName = name.toLowerCase();
      if (lowName.includes('estación de servicio') || lowName.includes('gasolinera') || lowName.includes('repsol') || lowName.includes('cepsa')) return;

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
        subType: category.subType,
        label: category.label,
        locality: tags['addr:city'] || tags['addr:town'] || tags['addr:village'] || 'Entorno rural / municipio cercano',
        elevation: tags.ele ? `${tags.ele} m` : 'Ver relieve en mapa',
        access: this.formatAccess(tags),
        description: rawDesc
      });
    });

    wikiPlaces.forEach(wp => {
      const distance = this.calcDistanceKm(originLat, originLon, wp.lat, wp.lon);
      const cat = this.classify({}, wp.title);

      candidates.push({
        id: 'wiki-' + wp.pageid,
        name: wp.title,
        lat: wp.lat,
        lon: wp.lon,
        distance: distance,
        category: cat.type,
        subType: cat.subType,
        label: cat.label,
        locality: 'Documentado en Wikipedia',
        elevation: 'Ver relieve en mapa',
        access: 'Comprobar acceso en vista Satélite PNOA',
        description: 'Monumento o enclave documentado.'
      });
    });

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
    if (tags.access === 'private' || tags.access === 'no') return '⚠️ Acceso privado / restringido';
    if (tags.surface === 'unpaved' || tags.surface === 'dirt' || tags.highway === 'track') return '🚙 Carril de tierra / pista rural';
    if (tags.access === 'yes' || tags.access === 'permissive') return '✅ Acceso libre / público';
    return '🛣️ Comprobar último tramo en Satélite PNOA';
  },

  classify(tags, name = '') {
    const lowName = name.toLowerCase();
    if (
      tags.abandoned === 'yes' || tags.disused === 'yes' || tags.ruins === 'yes' ||
      tags['abandoned:building'] || tags['ruins:building'] || tags.building === 'ruins' ||
      tags['disused:amenity'] || tags.historic === 'ruins' || lowName.includes('ruina') ||
      lowName.includes('abandonad') || lowName.includes('hacienda') || lowName.includes('cortijo') ||
      lowName.includes('fábrica') || lowName.includes('molino') || lowName.includes('estación')
    ) {
      return { type: 'abandoned', subType: 'ruins', label: '🏚️ Ruina / Hacienda / Cortijo' };
    }
    if (tags.historic === 'castle' || tags.historic === 'fort' || tags.building === 'castle' || lowName.includes('castillo') || lowName.includes('alcázar') || lowName.includes('puerta de sevilla') || lowName.includes('puerta de córdoba')) {
      return { type: 'historic', subType: 'castle', label: '🏰 Castillo / Alcázar / Fortaleza' };
    }
    if (tags.historic === 'tower') {
      return { type: 'historic', subType: 'tower', label: '🗼 Torre / Atalaya' };
    }
    if (
      tags.amenity === 'place_of_worship' || tags.historic === 'church' || tags.historic === 'chapel' ||
      tags.historic === 'monastery' || tags.building === 'monastery' || tags.building === 'chapel' ||
      tags.landuse === 'religious' || lowName.includes('iglesia') || lowName.includes('ermita') ||
      lowName.includes('monasterio') || lowName.includes('convento') || lowName.includes('frailes')
    ) {
      return { type: 'historic', subType: 'church', label: '⛪ Iglesia / Ermita / Monasterio' };
    }
    return { type: 'historic', subType: 'monument', label: '🗿 Monumento / Estructura' };
  },

  guessName(tags) {
    if (tags.historic === 'monastery' || tags.building === 'monastery' || tags.landuse === 'religious' || tags['disused:amenity'] === 'monastery') {
      return 'Monasterio / Convento (Sin nombre en mapa)';
    }
    if (tags.abandoned === 'yes' || tags.ruins === 'yes' || tags['abandoned:building'] || tags.building === 'ruins' || tags['disused:amenity']) {
      return 'Edificio / Ruina abandonada (Sin nombre)';
    }
    if (tags.historic === 'chapel' || tags.building === 'chapel') return 'Ermita (Sin nombre)';
    if (tags.historic === 'castle' || tags.historic === 'fort' || tags.building === 'castle') return 'Castillo / Fortaleza (Sin nombre)';
    if (tags.historic === 'tower') return 'Torre / Atalaya (Sin nombre)';
    if (tags.historic === 'manor' || tags.historic === 'building') return 'Edificio histórico / Hacienda (Sin nombre)';
    return null;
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
