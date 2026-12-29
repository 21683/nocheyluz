const Search = {
  async findHitos(lat, lon, radiusKm) {
    const radiusMeters = radiusKm * 1000;

    // 1. Consulta profunda a OpenStreetMap (por etiquetas Y por nombres típicos españoles/andaluces)
    const query = `
      [out:json][timeout:30];
      (
        nwr["abandoned"="yes"](around:${radiusMeters},${lat},${lon});
        nwr["disused"="yes"](around:${radiusMeters},${lat},${lon});
        nwr["ruins"="yes"](around:${radiusMeters},${lat},${lon});
        nwr["abandoned:building"](around:${radiusMeters},${lat},${lon});
        nwr["ruins:building"](around:${radiusMeters},${lat},${lon});
        nwr["building"="ruins"](around:${radiusMeters},${lat},${lon});
        nwr["historic"](around:${radiusMeters},${lat},${lon});
        nwr["amenity"~"place_of_worship|monastery"](around:${radiusMeters},${lat},${lon});
        nwr["man_made"~"windmill|watermill|lighthouse|chimney|mineshaft|adit"](around:${radiusMeters},${lat},${lon});
        nwr["name"~"Castillo|Monasterio|Hacienda|Cortijo|Ermita|Convento|Torre|Atalaya|Ruina|Molino|Bodega|Fábrica|Acueducto|Santuario|Necrópolis|Dolmen|Alhonoz|Frailes",i](around:${radiusMeters},${lat},${lon});
      );
      out center;
    `;

    const osmPromise = fetch(CONFIG.overpassUrl, {
      method: 'POST',
      body: 'data=' + encodeURIComponent(query)
    }).then(r => r.json()).catch(() => ({ elements: [] }));

    // 2. Consulta paralela a Wikidata (cubre el radio completo sin límite de 10 km y saca monumentos, castillos y ruinas catalogadas)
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
            wd:Q23413 wd:Q44613 wd:Q16970 wd:Q108325 wd:Q839954 wd:Q109607 wd:Q3947 wd:Q1302299 wd:Q12280 wd:Q35112127 wd:Q570116
          }
          SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en". }
        }
        LIMIT 80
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
    } catch (e) {
      console.warn('Error Wikidata:', e);
      return [];
    }
  },

  processResults(osmElements, wikiPlaces, originLat, originLon) {
    const uniqueMap = new Map();

    // Procesar OpenStreetMap
    osmElements.forEach(el => {
      const hLat = el.lat || (el.center && el.center.lat);
      const hLon = el.lon || (el.center && el.center.lon);
      if (!hLat || !hLon) return;

      const tags = el.tags || {};
      // Excluir ruido urbano (torretas eléctricas, antenas, farolas, paradas de bus)
      if (tags.power || tags['tower:type'] === 'lighting' || tags['tower:type'] === 'communication' || tags.highway === 'bus_stop') return;

      const name = tags.name || tags['name:es'] || this.guessName(tags);
      // Descartar nodos sin nombre que sean solo placas conmemorativas o cruces urbanas pequeñas
      if (name === 'Hito catalogado' && !tags.abandoned && !tags.ruins) return;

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

    // Procesar Wikidata (Castillo de Alhonoz, monasterios, yacimientos, etc.)
    wikiPlaces.forEach(wp => {
      if (!wp.name || wp.name.startsWith('Q')) return;
      const distance = this.calcDistanceKm(originLat, originLon, wp.lat, wp.lon);
      const cat = this.classify({}, wp.name);
      const key = `${wp.name.toLowerCase()}-${wp.lat.toFixed(3)}-${wp.lon.toFixed(3)}`;

      if (!uniqueMap.has(key)) {
        uniqueMap.set(key, {
          id: 'wd-' + Math.random().toString(36).substr(2, 6),
          name: wp.name,
          lat: wp.lat,
          lon: wp.lon,
          distance: distance,
          category: cat.type,
          label: cat.label,
          access: 'Consultar ruta de acceso',
          description: 'Patrimonio / Hito catalogado en Wikidata.'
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
    return { type: 'historic', label: '🗿 Monumento / Yacimiento' };
  },

  guessName(tags) {
    if (tags.abandoned === 'yes' || tags.ruins === 'yes' || tags['abandoned:building']) return 'Edificio / Ruina abandonada';
    if (tags.historic === 'chapel') return 'Ermita';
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

