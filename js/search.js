const Search = {
  async findHitos(lat, lon, radiusKm) {
    const radiusMeters = radiusKm * 1000;

    // Consulta limpia: solo estructuras con volumen o interés fotográfico real (fuera tumbas, yacimientos rasos y casas de urbanización)
    const query = `
      [out:json][timeout:30];
      (
        nwr["abandoned"="yes"]["building"!~"house|residential|apartments|garage"](around:${radiusMeters},${lat},${lon});
        nwr["disused"="yes"]["building"!~"house|residential|apartments|garage"](around:${radiusMeters},${lat},${lon});
        nwr["ruins"="yes"]["historic"!="archaeological_site"](around:${radiusMeters},${lat},${lon});
        nwr["abandoned:building"]["abandoned:building"!~"house|residential"](around:${radiusMeters},${lat},${lon});
        nwr["building"="ruins"](around:${radiusMeters},${lat},${lon});
        nwr["historic"~"ruins|castle|monastery|church|chapel|fort|manor|aqueduct|bridge|battlefield"](around:${radiusMeters},${lat},${lon});
        nwr["historic"="tower"]["tower:type"!~"lighting|communication|power"](around:${radiusMeters},${lat},${lon});
        nwr["amenity"~"place_of_worship|monastery"](around:${radiusMeters},${lat},${lon});
        nwr["man_made"~"windmill|watermill|lighthouse|chimney"](around:${radiusMeters},${lat},${lon});
        nwr["name"~"Castillo|Monasterio|Hacienda|Cortijo|Ermita|Convento|Torre|Atalaya|Ruina|Molino|Bodega|Fábrica|Acueducto|Santuario|Alhonoz|Frailes",i](around:${radiusMeters},${lat},${lon});
      );
      out center tags;
    `;

    const osmPromise = fetch(CONFIG.overpassUrl, {
      method: 'POST',
      body: 'data=' + encodeURIComponent(query)
    }).then(r => r.json()).catch(() => ({ elements: [] }));

    // Wikidata: solo castillos, monasterios, iglesias, ermitas, fortalezas y edificios históricos en pie (fuera yacimientos rasos)
    const wikidataPromise = this.fetchWikidataPlaces(lat, lon, radiusKm);

    const [osmData, wikiPlaces] = await Promise.all([osmPromise, wikidataPromise]);

    return this.processResults(osmData.elements || [], wikiPlaces, lat, lon);
  },

  async fetchWikidataPlaces(lat, lon, radiusKm) {
    try {
      const p = 'https:/' + '/';
      const endpoint = p + 'query.wikidata' + '.org/sparql';
      const sparql = `
        SELECT DISTINCT ?place ?placeLabel ?location WHERE {
          SERVICE wikibase:around {
            ?place wdt:P625 ?location .
            bd:serviceParam wikibase:center "Point(${lon} ${lat})"^^geo:wktLiteral .
            bd:serviceParam wikibase:radius "${radiusKm}" .
          }
          ?place wdt:P31/wdt:P279* ?type .
          VALUES ?type {
            wd:Q23413 wd:Q44613 wd:Q16970 wd:Q108325 wd:Q109607 wd:Q1302299 wd:Q12280 wd:Q35112127 wd:Q57821
          }
          SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en". }
        }
        LIMIT 60
      `;
      const url = `${endpoint}?format=json&query=${encodeURIComponent(sparql)}`;
      const res = await fetch(url, { headers: { 'Accept': 'application/sparql-results+json' } });
      const data = await res.json();

      return (data.results && data.results.bindings) ? data.results.bindings.map(b => {
        const coords = b.location.value.replace('Point(', '').replace(')', '').split(' ');
        return {
          name: b.placeLabel.value,
          lon: parseFloat(coords[0]),
          lat: parseFloat(coords[1])
        };
      }) : [];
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
      // Descartar ruido, tumbas, necrópolis, cruces sueltas, urbanizaciones y antenas
      if (
        tags.power || tags['tower:type'] === 'lighting' || tags['tower:type'] === 'communication' ||
        tags.historic === 'archaeological_site' || tags.historic === 'tomb' || tags.historic === 'wayside_cross' ||
        tags.cemetery || tags.landuse === 'cemetery' || tags.landuse === 'residential'
      ) return;

      const name = tags.name || tags['name:es'] || this.guessName(tags);
      const lowName = name.toLowerCase();

      // Filtrar palabras que suelen ser yacimientos rasos o tumbas sin estructura fotogénica
      if (
        lowName.includes('tumba') || lowName.includes('necrópolis') || lowName.includes('yacimiento') ||
        lowName.includes('canterones') || lowName.includes('castellares') || lowName.includes('villa romana')
      ) return;

      // Si no tiene nombre propio, solo aceptarlo si es claramente una ruina o edificio abandonado fuera de casco urbano
      if (name === 'Hito catalogado') return;

      const category = this.classify(tags, name);
      const distance = this.calcDistanceKm(originLat, originLon, hLat, hLon);

      candidates.push({
        id: el.id,
        name: name,
        lat: hLat,
        lon: hLon,
        distance: distance,
        category: category.type,
        label: category.label,
        locality: tags['addr:city'] || tags['addr:town'] || tags['addr:village'] || 'Entorno rural / municipio cercano',
        elevation: tags.ele ? `${tags.ele} m` : 'Consultar en mapa topográfico',
        access: this.formatAccess(tags),
        description: tags.description || tags.note || tags.heritage ? 'Bien patrimonial / estructura catalogada.' : 'Estructura localizada en cartografía abierta.'
      });
    });

    wikiPlaces.forEach(wp => {
      if (!wp.name || wp.name.startsWith('Q')) return;
      const lowName = wp.name.toLowerCase();
      if (
        lowName.includes('tumba') || lowName.includes('necrópolis') || lowName.includes('yacimiento') ||
        lowName.includes('canterones') || lowName.includes('castellares') || lowName.includes('museo')
      ) return;

      const distance = this.calcDistanceKm(originLat, originLon, wp.lat, wp.lon);
      const cat = this.classify({}, wp.name);

      candidates.push({
        id: 'wd-' + Math.random().toString(36).substr(2, 6),
        name: wp.name,
        lat: wp.lat,
        lon: wp.lon,
        distance: distance,
        category: cat.type,
        label: cat.label,
        locality: 'Catalogado en Wikidata',
        elevation: 'Ver relieve 3D / IGN',
        access: 'Verificar acceso por camino en vista Satélite',
        description: 'Monumento o estructura histórica documentada.'
      });
    });

    // Ordenar por distancia y agrupar puntos que estén a menos de 150m entre sí (evita duplicados)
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


