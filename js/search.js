const Search = {
  async findHitos(lat, lon, radiusKm) {
    const radiusMeters = radiusKm * 1000;

    // 1. Consulta Profunda OpenStreetMap: ruinas, edificios/fincas con nombre, pecios, hornos y chimeneas
    const query = `
      [out:json][timeout:30];
      (
        nwr["abandoned"="yes"]["highway"!~"."]["railway"!~"rail|switch|level_crossing"]["landuse"!~"."]["natural"!~"."]["building"!~"house|residential|apartments|garage"](around:${radiusMeters},${lat},${lon});
        nwr["disused"="yes"]["highway"!~"."]["railway"!~"rail|switch|level_crossing"]["landuse"!~"."]["natural"!~"."]["building"!~"house|residential|apartments|garage"](around:${radiusMeters},${lat},${lon});
        nwr["ruins"="yes"]["historic"!="archaeological_site"]["highway"!~"."]["natural"!~"."](around:${radiusMeters},${lat},${lon});
        nwr["ruined"="yes"](around:${radiusMeters},${lat},${lon});
        nwr["building:condition"="ruined"](around:${radiusMeters},${lat},${lon});
        nwr["abandoned:building"]["abandoned:building"!~"house|residential"](around:${radiusMeters},${lat},${lon});
        nwr["disused:amenity"](around:${radiusMeters},${lat},${lon});
        nwr["building"~"ruins|monastery|chapel|castle|farm|barn|industrial|warehouse"]["name"](around:${radiusMeters},${lat},${lon});
        nwr["building"]["name"~"Hacienda|Cortijo|Monasterio|Convento|Frailes|Monjes|Guirris|Güirris|Ermita|Castillo|Alcázar|Torre|Atalaya|Molino|Fábrica|Bodega|Venta|Caserío|Silo|Ruina|Alhonoz",i](around:${radiusMeters},${lat},${lon});
        nwr["landuse"="farmyard"]["name"](around:${radiusMeters},${lat},${lon});
        nwr["landuse"="religious"](around:${radiusMeters},${lat},${lon});
        nwr["historic"~"ruins|castle|monastery|church|chapel|fort|manor|aqueduct|bridge|wreck|aircraft|locomotive"](around:${radiusMeters},${lat},${lon});
        nwr["historic"~"building|yes"]["name"](around:${radiusMeters},${lat},${lon});
        nwr["historic"="tower"]["tower:type"!~"lighting|communication|power"](around:${radiusMeters},${lat},${lon});
        nwr["amenity"~"place_of_worship|monastery"](around:${radiusMeters},${lat},${lon});
        nwr["man_made"~"windmill|watermill|lighthouse|chimney|wreck|mineshaft|kiln|lime_kiln|water_tower|works"](around:${radiusMeters},${lat},${lon});
        nwr["landuse"~"quarry|scrapyard"]["name"](around:${radiusMeters},${lat},${lon});
        nwr["name"~"Castillo|Alcázar|Monasterio|Hacienda|Cortijo|Ermita|Convento|Ruina|Molino|Bodega|Fábrica|Acueducto|Santuario|Alhonoz|Frailes|Monjes|Guirris|Güirris",i]["highway"!~"."]["railway"!~"."]["natural"!~"."]["waterway"!~"."]["boundary"!~"."]["place"!~"."]["amenity"!="fuel"](around:${radiusMeters},${lat},${lon});
      );
      out center tags;
    `;

    const osmPromise = fetch(CONFIG.overpassUrl, {
      method: 'POST',
      body: 'data=' + encodeURIComponent(query)
    }).then(r => {
      if (!r.ok) throw new Error('Servidor OSM ocupado');
      return r.json();
    }).catch(() => ({ elements: [] }));

    // 2. Nomenclátor Geográfico Básico de España (WFS Oficial IGN - Topónimos rurales MTN25)
    const ngbePromise = this.fetchIgnNgbeWfs(lat, lon, Math.min(radiusKm, 35));

    // 3. Wikipedia Geosearch (hasta 10 km)
    const wikiPromise = this.fetchWikiGeo(lat, lon, Math.min(radiusMeters, 10000));

    // 4. Wikidata Patrimonio y Arquitectura (hasta 30 km)
    const wdPromise = this.fetchWikidataPatrimonio(lat, lon, Math.min(radiusKm, 30));

    const [osmData, ngbeFeatures, wikiPlaces, wdPlaces] = await Promise.all([osmPromise, ngbePromise, wikiPromise, wdPromise]);

    return this.processResults(osmData.elements || [], ngbeFeatures, wikiPlaces, wdPlaces, lat, lon);
  },
  // Consulta Oficial JSONP del IGN España (CartoCiudad - cero bloqueos CORS en navegador y móvil)
  async fetchIgnNgbeWfs(lat, lon, radiusKm) {
    const found = [];
    try {
      const p = 'https:/' + '/';
      // 1. Averiguar municipio/provincia del pin con reverseGeocode JSONP
      const muni = await new Promise((resolve) => {
        const cb = 'ignRev_' + Date.now() + '_' + Math.floor(Math.random() * 10000);
        const s = document.createElement('script');
        const t = setTimeout(() => { delete window[cb]; s.remove(); resolve(''); }, 4000);
        window[cb] = (d) => { clearTimeout(t); delete window[cb]; s.remove(); resolve((d && (d.muni || d.province)) || ''); };
        s.src = `${p}www.cartociudad` + `.es/geocoder/api/geocoder/reverseGeocodeJsonp?lon=${lon}&lat=${lat}&callback=${cb}`;
        s.onerror = () => { clearTimeout(t); delete window[cb]; s.remove(); resolve(''); };
        document.head.appendChild(s);
      });

      const keywords = ['Cortijo', 'Hacienda', 'Ruinas', 'Ermita', 'Castillo', 'Monasterio', 'Molino', 'Torre'];
      const queries = keywords.map(kw => {
        const q = muni ? `${kw} ${muni}` : kw;
        return new Promise((resolve) => {
          const cb = 'ignQ_' + Date.now() + '_' + Math.floor(Math.random() * 100000);
          const s = document.createElement('script');
          const t = setTimeout(() => { delete window[cb]; s.remove(); resolve([]); }, 5000);
          window[cb] = (data) => { clearTimeout(t); delete window[cb]; s.remove(); resolve(Array.isArray(data) ? data : []); };
          s.src = `${p}www.cartociudad` + `.es/geocoder/api/geocoder/candidatesJsonp?q=${encodeURIComponent(q)}&lat=${lat}&lon=${lon}&limit=15&callback=${cb}`;
          s.onerror = () => { clearTimeout(t); delete window[cb]; s.remove(); resolve([]); };
          document.head.appendChild(s);
        });
      });

      const batches = await Promise.all(queries);
      batches.flat().forEach(item => {
        if (!item || !item.lat || !item.lng) return;
        const dist = this.calcDistanceKm(lat, lon, parseFloat(item.lat), parseFloat(item.lng));
        if (dist <= radiusKm) {
          found.push({
            properties: {
              nombre: item.address || item.name || '',
              municipio: [item.muni, item.province].filter(Boolean).join(', ')
            },
            geometry: { type: 'Point', coordinates: [parseFloat(item.lng), parseFloat(item.lat)] }
          });
        }
      });
    } catch (e) {
      console.warn('IGN JSONP:', e);
    }
    return found;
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

  async fetchWikidataPatrimonio(lat, lon, radiusKm) {
    try {
      const sparql = `
        SELECT DISTINCT ?place ?placeLabel ?coord WHERE {
          SERVICE wikibase:around {
            ?place wdt:P625 ?coord .
            bd:serviceParam wikibase:center "Point(${lon} ${lat})"^^geo:wktLiteral .
            bd:serviceParam wikibase:radius "${radiusKm}" .
          }
          ?place wdt:P31/wdt:P279* ?type .
          VALUES ?type {
            wd:Q109607 wd:Q23413 wd:Q16970 wd:Q44613 wd:Q160742
            wd:Q1785071 wd:Q1302299 wd:Q185187 wd:Q33506 wd:Q839954
            wd:Q12280 wd:Q47461344 wd:Q15661340 wd:Q811979
          }
          SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en". }
        } LIMIT 60
      `;
      const p = 'https:/' + '/';
      const url = `${p}query.wikidata` + `.org/sparql?format=json&query=${encodeURIComponent(sparql)}`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6500);
      const res = await fetch(url, {
        headers: { 'Accept': 'application/sparql-results+json' },
        signal: controller.signal
      });
      clearTimeout(timer);
      if (!res.ok) return [];
      const data = await res.json();
      return (data.results && data.results.bindings) ? data.results.bindings : [];
    } catch {
      return [];
    }
  },

  extractGeoCoords(geom) {
    if (!geom || !geom.coordinates) return null;
    if (geom.type === 'Point') return { lon: geom.coordinates[0], lat: geom.coordinates[1] };
    return null;
  },

  processResults(osmElements, ngbeFeatures, wikiPlaces, wdPlaces, originLat, originLon) {
    const candidates = [];
    const targetKeywords = [
      'hacienda', 'cortijo', 'monasterio', 'convento', 'frailes', 'monjes',
      'guirris', 'güirris', 'ermita', 'iglesia', 'castillo', 'alcázar',
      'fortaleza', 'torre', 'atalaya', 'molino', 'fábrica', 'bodega',
      'ruina', 'caserío', 'venta', 'santuario', 'acueducto', 'puente',
      'estación', 'mina', 'cantera', 'silo', 'alhonoz', 'palma'
    ];

    osmElements.forEach(el => {
      const hLat = el.lat || (el.center && el.center.lat);
      const hLon = el.lon || (el.center && el.center.lon);
      if (!hLat || !hLon) return;

      const tags = el.tags || {};
      if (
        tags.highway || (tags.landuse && !['religious', 'farmyard', 'quarry', 'scrapyard'].includes(tags.landuse)) ||
        tags.natural || tags.waterway || tags.boundary || tags.place ||
        (tags.railway && !['abandoned', 'disused', 'station'].includes(tags.railway)) ||
        (tags.railway === 'station' && tags.abandoned !== 'yes' && tags.disused !== 'yes') ||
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
      const rawDesc = tags.description || tags.note || (tags.heritage ? 'Bien patrimonial catalogado.' : 'Estructura localizada en cartografía rural.');

      candidates.push({
        id: el.id, name, lat: hLat, lon: hLon, distance,
        category: category.type, subType: category.subType, label: category.label,
        locality: tags['addr:city'] || tags['addr:town'] || tags['addr:village'] || 'Entorno rural / municipio cercano',
        elevation: tags.ele ? `${tags.ele} m` : 'Ver relieve en mapa',
        access: this.formatAccess(tags), description: rawDesc
      });
    });

    (ngbeFeatures || []).forEach((feat, idx) => {
      const props = feat.properties || {};
      const title = props.identificador_geografico || props.nombre || props.name || '';
      if (!title || title.length < 3) return;

      const lowTitle = title.toLowerCase();
      const tipo = (props.tipo_entidad || props.clase || '').toLowerCase();
      const isArchitectural = targetKeywords.some(kw => lowTitle.includes(kw)) ||
        tipo.includes('edific') || tipo.includes('monument') || tipo.includes('ruina') || tipo.includes('poblamiento');
      if (!isArchitectural) return;

      const coords = this.extractGeoCoords(feat.geometry);
      if (!coords) return;

      const distance = this.calcDistanceKm(originLat, originLon, coords.lat, coords.lon);
      const cat = this.classify({}, title);
      const muni = props.municipio || props.provincia || 'Mapa Topográfico IGN';

      candidates.push({
        id: 'ngbe-' + idx + '-' + Math.round(coords.lat * 10000),
        name: title, lat: coords.lat, lon: coords.lon, distance,
        category: cat.type, subType: cat.subType,
        label: `🇪🇸 IGN Topográfico • ${cat.label.replace(/^[^\s]+\s/, '')}`,
        locality: muni,
        elevation: props.altitud ? `${props.altitud} m` : 'Ver relieve en mapa',
        access: '🛣️ Comprobar carril en Topográfico IGN / PNOA',
        description: `Topónimo oficial del Mapa Topográfico Nacional (NGBE - IGN España) en ${muni}.`
      });
    });
    wikiPlaces.forEach(wp => {
      const distance = this.calcDistanceKm(originLat, originLon, wp.lat, wp.lon);
      const cat = this.classify({}, wp.title);
      candidates.push({
        id: 'wiki-' + wp.pageid, name: wp.title, lat: wp.lat, lon: wp.lon, distance,
        category: cat.type, subType: cat.subType, label: cat.label,
        locality: 'Documentado en Wikipedia', elevation: 'Ver relieve en mapa',
        access: 'Comprobar acceso en vista Satélite PNOA', description: 'Monumento o enclave documentado.'
      });
    });

    (wdPlaces || []).forEach((b, idx) => {
      const title = b.placeLabel && b.placeLabel.value;
      const coordStr = b.coord && b.coord.value;
      if (!title || !coordStr || title.startsWith('Q')) return;
      const m = coordStr.match(/Point\(([-\d.]+)\s+([-\d.]+)\)/);
      if (!m) return;
      const wLon = parseFloat(m[1]);
      const wLat = parseFloat(m[2]);
      const distance = this.calcDistanceKm(originLat, originLon, wLat, wLon);
      const cat = this.classify({}, title);

      candidates.push({
        id: 'wd-' + idx + '-' + Math.round(wLat * 10000),
        name: title, lat: wLat, lon: wLon, distance,
        category: cat.type, subType: cat.subType,
        label: `🏛️ Patrimonio • ${cat.label.replace(/^[^\s]+\s/, '')}`,
        locality: 'Catálogo Patrimonial Wikidata',
        elevation: 'Ver relieve en mapa',
        access: '🛣️ Comprobar acceso en Satélite PNOA',
        description: 'Enclave patrimonial o arquitectónico registrado en Wikidata.'
      });
    });

    candidates.sort((a, b) => a.distance - b.distance);
    const filtered = [];
    candidates.forEach(item => {
      const tooClose = filtered.some(existing => this.calcDistanceKm(existing.lat, existing.lon, item.lat, item.lon) < 0.12);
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
    if (tags.historic === 'wreck' || tags.historic === 'aircraft' || tags.historic === 'locomotive' || tags.man_made === 'wreck' || tags.landuse === 'scrapyard') {
      return { type: 'abandoned', subType: 'vehicle', label: '🚜 Vehículo / Pecio / Maquinaria' };
    }
    if (
      tags.abandoned === 'yes' || tags.disused === 'yes' || tags.ruins === 'yes' || tags.ruined === 'yes' ||
      tags['building:condition'] === 'ruined' || tags['abandoned:building'] || tags['ruins:building'] ||
      tags.building === 'ruins' || tags['disused:amenity'] || tags.historic === 'ruins' || lowName.includes('ruina') ||
      lowName.includes('abandonad') || lowName.includes('hacienda') || lowName.includes('cortijo') ||
      lowName.includes('fábrica') || lowName.includes('molino') || lowName.includes('guirris') || lowName.includes('güirris')
    ) return { type: 'abandoned', subType: 'ruins', label: '🏚️ Ruina / Hacienda / Cortijo' };
    if (tags.historic === 'castle' || tags.historic === 'fort' || tags.building === 'castle' || lowName.includes('castillo') || lowName.includes('alcázar')) {
      return { type: 'historic', subType: 'castle', label: '🏰 Castillo / Alcázar / Fortaleza' };
    }
    if (tags.historic === 'tower') return { type: 'historic', subType: 'tower', label: '🗼 Torre / Atalaya' };
    if (
      tags.amenity === 'place_of_worship' || tags.historic === 'church' || tags.historic === 'chapel' ||
      tags.historic === 'monastery' || tags.building === 'monastery' || tags.building === 'chapel' ||
      tags.landuse === 'religious' || lowName.includes('iglesia') || lowName.includes('ermita') ||
      lowName.includes('monasterio') || lowName.includes('convento') || lowName.includes('frailes') || lowName.includes('monjes')
    ) return { type: 'historic', subType: 'church', label: '⛪ Iglesia / Ermita / Monasterio' };
    return { type: 'historic', subType: 'monument', label: '🗿 Monumento / Estructura' };
  },

  guessName(tags) {
    if (tags.historic === 'monastery' || tags.building === 'monastery' || tags.landuse === 'religious' || tags['disused:amenity'] === 'monastery') return 'Monasterio / Convento (Sin nombre en mapa)';
    if (tags.abandoned === 'yes' || tags.ruins === 'yes' || tags.ruined === 'yes' || tags['building:condition'] === 'ruined' || tags['abandoned:building'] || tags.building === 'ruins' || tags['disused:amenity']) return 'Edificio / Ruina abandonada (Sin nombre)';
    if (tags.historic === 'chapel' || tags.building === 'chapel') return 'Ermita (Sin nombre)';
    if (tags.historic === 'castle' || tags.historic === 'fort' || tags.building === 'castle') return 'Castillo / Fortaleza (Sin nombre)';
    if (tags.historic === 'tower') return 'Torre / Atalaya (Sin nombre)';
    if (tags.historic === 'wreck' || tags.man_made === 'wreck') return 'Vehículo / Restos abandonados';
    if (tags.man_made === 'kiln' || tags.man_made === 'lime_kiln') return 'Horno / Calera antigua';
    if (tags.man_made === 'water_tower') return 'Torre / Depósito de agua';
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
