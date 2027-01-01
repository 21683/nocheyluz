const Search = {
  async findHitos(lat, lon, radiusKm) {
    const radiusMeters = radiusKm * 1000;

    // 1. Overpass Universal por coordenadas exactas (cubre toda España: ruinas, minas, fábricas, faros, torres, vehículos, ermitas...)
    const query = `
      [out:json][timeout:45];
      (
        nwr["abandoned"="yes"]["highway"!~"."]["railway"!~"rail|switch|level_crossing"]["landuse"!~"forest|meadow|farmland|grass"]["natural"!~"."]["building"!~"house|residential|apartments|garage"](around:${radiusMeters},${lat},${lon});
        nwr["disused"="yes"]["highway"!~"."]["railway"!~"rail|switch|level_crossing"]["landuse"!~"forest|meadow|farmland|grass"]["natural"!~"."]["building"!~"house|residential|apartments|garage"](around:${radiusMeters},${lat},${lon});
        nwr["ruins"="yes"]["highway"!~"."]["natural"!~"."](around:${radiusMeters},${lat},${lon});
        nwr["ruined"="yes"](around:${radiusMeters},${lat},${lon});
        nwr["building:condition"="ruined"](around:${radiusMeters},${lat},${lon});
        nwr["abandoned:building"]["abandoned:building"!~"house|residential"](around:${radiusMeters},${lat},${lon});
        nwr["disused:amenity"](around:${radiusMeters},${lat},${lon});
        nwr["building"~"ruins|monastery|chapel|castle|bunker"](around:${radiusMeters},${lat},${lon});
        nwr["building"]["name"~"Cortijo|Hacienda|Caserío|Molino|Venta|Monasterio|Convento|Ermita|Ruina|Fábrica|Bodega|Torre|Alcázar|Castillo",i](around:${radiusMeters},${lat},${lon});
        nwr["landuse"="farmyard"]["name"~"Cortijo|Hacienda|Caserío|Molino|Venta",i](around:${radiusMeters},${lat},${lon});
        nwr["landuse"="religious"](around:${radiusMeters},${lat},${lon});
        nwr["historic"~"ruins|castle|monastery|church|chapel|fort|manor|aqueduct|bridge|wreck|aircraft|locomotive|bunker|pillbox|mine|industrial"](around:${radiusMeters},${lat},${lon});
        nwr["historic"~"building|yes"]["name"](around:${radiusMeters},${lat},${lon});
        nwr["historic"="tower"]["tower:type"!~"lighting|communication|power"](around:${radiusMeters},${lat},${lon});
        nwr["amenity"~"place_of_worship|monastery"](around:${radiusMeters},${lat},${lon});
        nwr["man_made"~"windmill|watermill|lighthouse|chimney|wreck|mineshaft|adit|kiln|lime_kiln|water_tower|bunker_silo"](around:${radiusMeters},${lat},${lon});
        nwr["landuse"~"quarry|scrapyard"]["name"](around:${radiusMeters},${lat},${lon});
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

    // 2. Wikidata Patrimonio por coordenadas exactas (toda España, sin fronteras)
    const wdPromise = this.fetchWikidataAround(lat, lon, Math.min(radiusKm, 60));

    // 3. Wikipedia Geosearch por coordenadas exactas
    const wikiPromise = this.fetchWikiGeo(lat, lon, Math.min(radiusMeters, 10000));

    // 4. IGN España dirigido según los criterios activos o palabras universales en el círculo
    const ignPromise = this.fetchIgnCircle(lat, lon, radiusKm);

    const [osmData, wdPlaces, wikiPlaces, ignPlaces] = await Promise.all([osmPromise, wdPromise, wikiPromise, ignPromise]);

    return this.processResults(osmData.elements || [], wdPlaces, wikiPlaces, ignPlaces, lat, lon);
  },
  async fetchWikidataAround(lat, lon, radiusKm) {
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
            wd:Q12280 wd:Q47461344 wd:Q15661340 wd:Q811979 wd:Q820477
          }
          SERVICE wikibase:label { bd:serviceParam wikibase:language "es,ast,gl,ca,eu,en". }
        } LIMIT 150
      `;
      const p = 'https:/' + '/';
      const url = `${p}query.wikidata` + `.org/sparql?format=json&query=${encodeURIComponent(sparql)}`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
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

  async fetchWikiGeo(lat, lon, radiusMeters) {
    try {
      const p = 'https:/' + '/';
      const wikiApi = p + 'es.wiki' + 'pedia.org/w/api.php';
      const url = `${wikiApi}?action=query&list=geosearch&gscoord=${lat}|${lon}&gsradius=${radiusMeters}&gslimit=80&format=json&origin=*`;
      const res = await fetch(url);
      const data = await res.json();
      return (data.query && data.query.geosearch) ? data.query.geosearch : [];
    } catch {
      return [];
    }
  },

  async fetchIgnCircle(lat, lon, radiusKm) {
    const found = [];
    try {
      const p = 'https:/' + '/';
      // Obtener los 4 municipios principales dentro del círculo
      const scanMeters = Math.min(radiusKm, 50) * 1000;
      const townQuery = `[out:json][timeout:10];node["place"~"city|town|village"](around:${scanMeters},${lat},${lon});out body;`;
      let towns = [];
      try {
        const res = await fetch(CONFIG.overpassUrl, {
          method: 'POST',
          body: 'data=' + encodeURIComponent(townQuery)
        });
        const data = await res.json();
        towns = (data.elements || [])
          .map(e => ({ name: e.tags && e.tags.name, d: this.calcDistanceKm(lat, lon, e.lat, e.lon) }))
          .filter(t => t.name)
          .sort((a, b) => a.d - b.d)
          .map(t => t.name)
          .slice(0, 4);
      } catch {}

      if (towns.length === 0) return [];

      // Si el usuario marcó criterios concretos en Filters, buscamos esos; si no, los universales rurales de España
      let keywords = ['Ruinas', 'Ermita', 'Castillo', 'Molino', 'Torre', 'Cortijo', 'Hacienda', 'Monasterio', 'Convento'];
      if (typeof Filters !== 'undefined' && Array.isArray(Filters.state)) {
        const selected = Filters.state.filter(i => i.checked).map(i => i.term);
        if (selected.length > 0) keywords = selected.slice(0, 8);
      }

      for (const town of towns) {
        for (const kw of keywords) {
          const q = `${kw} ${town}`;
          const batch = await new Promise((resolve) => {
            const cb = 'ignC_' + Math.floor(Math.random() * 1000000);
            const s = document.createElement('script');
            const t = setTimeout(() => { delete window[cb]; s.remove(); resolve([]); }, 4500);
            window[cb] = (data) => {
              clearTimeout(t);
              delete window[cb];
              s.remove();
              resolve(Array.isArray(data) ? data : []);
            };
            s.src = `${p}www.cartociudad` + `.es/geocoder/api/geocoder/candidatesJsonp?q=${encodeURIComponent(q)}&limit=25&callback=${cb}`;
            s.onerror = () => { clearTimeout(t); delete window[cb]; s.remove(); resolve([]); };
            document.body.appendChild(s);
          });

          batch.forEach(item => {
            if (!item || !item.lat || !item.lng) return;
            const iLat = parseFloat(item.lat);
            const iLon = parseFloat(item.lng);
            const dist = this.calcDistanceKm(lat, lon, iLat, iLon);
            if (dist <= radiusKm) {
              found.push({
                title: item.address || item.name || '',
                muni: [item.muni, item.province].filter(Boolean).join(', '),
                lat: iLat,
                lon: iLon,
                distance: dist
              });
            }
          });
          await new Promise(r => setTimeout(r, 120));
        }
      }
    } catch {}
    return found;
  },
  processResults(osmElements, wdPlaces, wikiPlaces, ignPlaces, originLat, originLon) {
    const candidates = [];

    osmElements.forEach(el => {
      const hLat = el.lat || (el.center && el.center.lat);
      const hLon = el.lon || (el.center && el.center.lon);
      if (!hLat || !hLon) return;

      const tags = el.tags || {};
      if (
        tags.highway || (tags.landuse && !['religious', 'quarry', 'scrapyard'].includes(tags.landuse)) ||
        tags.natural || tags.waterway || tags.boundary || tags.place ||
        (tags.railway && !['abandoned', 'disused'].includes(tags.railway)) ||
        tags.power || tags['tower:type'] === 'lighting' || tags['tower:type'] === 'communication' ||
        tags.historic === 'tomb' || tags.historic === 'wayside_cross' ||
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
      const rawDesc = tags.description || tags.note || (tags.heritage ? 'Bien patrimonial catalogado.' : 'Estructura localizada por coordenadas.');

      candidates.push({
        id: el.id, name, lat: hLat, lon: hLon, distance,
        category: category.type, subType: category.subType, label: category.label,
        locality: tags['addr:city'] || tags['addr:town'] || tags['addr:village'] || 'Entorno rural / campo abierto',
        elevation: tags.ele ? `${tags.ele} m` : 'Ver relieve en mapa',
        access: this.formatAccess(tags), description: rawDesc
      });
    });

    (ignPlaces || []).forEach((ign, idx) => {
      if (!ign.title || ign.title.length < 3) return;
      const cat = this.classify({}, ign.title);
      candidates.push({
        id: 'ign-' + idx + '-' + Math.round(ign.lat * 10000),
        name: ign.title, lat: ign.lat, lon: ign.lon, distance: ign.distance,
        category: cat.type, subType: cat.subType,
        label: `🇪🇸 IGN Topográfico • ${cat.label.replace(/^[^\s]+\s/, '')}`,
        locality: ign.muni || 'Mapa Topográfico IGN España',
        elevation: 'Ver relieve en mapa',
        access: '🛣️ Comprobar carril en Topográfico IGN / PNOA',
        description: `Topónimo oficial del IGN España (${ign.muni || 'España'}).`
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
      tags.building === 'ruins' || tags['disused:amenity'] || tags.historic === 'ruins' || tags.historic === 'mine' ||
      tags.man_made === 'mineshaft' || tags.man_made === 'adit' || lowName.includes('ruina') ||
      lowName.includes('abandonad') || lowName.includes('hacienda') || lowName.includes('cortijo') ||
      lowName.includes('fábrica') || lowName.includes('molino') || lowName.includes('mina') || lowName.includes('casona') || lowName.includes('pazo')
    ) return { type: 'abandoned', subType: 'ruins', label: '🏚️ Ruina / Arquitectura Rural / Mina' };
    if (tags.historic === 'castle' || tags.historic === 'fort' || tags.building === 'castle' || tags.building === 'bunker' || tags.historic === 'bunker' || lowName.includes('castillo') || lowName.includes('alcázar') || lowName.includes('búnker')) {
      return { type: 'historic', subType: 'castle', label: '🏰 Castillo / Fortaleza / Búnker' };
    }
    if (tags.historic === 'tower' || tags.man_made === 'lighthouse') return { type: 'historic', subType: 'tower', label: '🗼 Torre / Atalaya / Faro' };
    if (
      tags.amenity === 'place_of_worship' || tags.historic === 'church' || tags.historic === 'chapel' ||
      tags.historic === 'monastery' || tags.building === 'monastery' || tags.building === 'chapel' ||
      tags.landuse === 'religious' || lowName.includes('iglesia') || lowName.includes('ermita') ||
      lowName.includes('monasterio') || lowName.includes('convento') || lowName.includes('frailes') || lowName.includes('monjes') || lowName.includes('santuario')
    ) return { type: 'historic', subType: 'church', label: '⛪ Iglesia / Ermita / Monasterio' };
    return { type: 'historic', subType: 'monument', label: '🗿 Monumento / Estructura' };
  },

  guessName(tags) {
    if (tags.historic === 'monastery' || tags.building === 'monastery' || tags.landuse === 'religious' || tags['disused:amenity'] === 'monastery') return 'Monasterio / Convento (Sin nombre en mapa)';
    if (tags.abandoned === 'yes' || tags.ruins === 'yes' || tags.ruined === 'yes' || tags['building:condition'] === 'ruined' || tags['abandoned:building'] || tags.building === 'ruins' || tags['disused:amenity']) return 'Edificio / Ruina abandonada (Sin nombre)';
    if (tags.historic === 'chapel' || tags.building === 'chapel') return 'Ermita (Sin nombre)';
    if (tags.historic === 'castle' || tags.historic === 'fort' || tags.building === 'castle') return 'Castillo / Fortaleza (Sin nombre)';
    if (tags.building === 'bunker' || tags.historic === 'bunker' || tags.historic === 'pillbox') return 'Búnker / Fortificación (Sin nombre)';
    if (tags.historic === 'tower') return 'Torre / Atalaya (Sin nombre)';
    if (tags.man_made === 'lighthouse') return 'Faro (Sin nombre)';
    if (tags.man_made === 'mineshaft' || tags.man_made === 'adit' || tags.historic === 'mine') return 'Mina / Cargadero antiguo';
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
