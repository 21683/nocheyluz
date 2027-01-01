const Search = {
  async findHitos(lat, lon, radiusKm) {
    const radiusMeters = radiusKm * 1000;

    // 1. OpenStreetMap quirúrgico (solo ruinas reales, monumentos y edificios rurales CON nombre)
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
        nwr["building"~"ruins|monastery|chapel|castle"]["name"](around:${radiusMeters},${lat},${lon});
        nwr["building"]["name"~"Hacienda|Cortijo|Monasterio|Convento|Frailes|Monjes|Guirris|Güirris|Ermita|Castillo|Alcázar|Torre|Atalaya|Molino|Fábrica|Bodega|Venta|Caserío|Silo|Ruina|Alhonoz|Palma",i](around:${radiusMeters},${lat},${lon});
        nwr["landuse"="religious"](around:${radiusMeters},${lat},${lon});
        nwr["historic"~"ruins|castle|monastery|church|chapel|fort|manor|aqueduct|bridge|wreck|aircraft|locomotive"](around:${radiusMeters},${lat},${lon});
        nwr["historic"~"building|yes"]["name"](around:${radiusMeters},${lat},${lon});
        nwr["historic"="tower"]["tower:type"!~"lighting|communication|power"](around:${radiusMeters},${lat},${lon});
        nwr["amenity"~"place_of_worship|monastery"](around:${radiusMeters},${lat},${lon});
        nwr["man_made"~"windmill|watermill|lighthouse|chimney|wreck|kiln|lime_kiln|water_tower"](around:${radiusMeters},${lat},${lon});
        nwr["name"~"Castillo|Alcázar|Monasterio|Hacienda|Cortijo|Ermita|Convento|Ruina|Molino|Bodega|Fábrica|Acueducto|Santuario|Alhonoz|Frailes|Monjes|Guirris|Güirris",i]["highway"!~"."]["railway"!~"."]["natural"!~"."]["waterway"!~"."]["boundary"!~"."]["place"!~"."]["amenity"!="fuel"](around:${radiusMeters},${lat},${lon});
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

    // 2. IGN España directo dentro del radio elegido
    const ignPromise = this.fetchIgnDirect(lat, lon, radiusKm);

    // 3. Wikipedia Geosearch
    const wikiPromise = this.fetchWikiGeo(lat, lon, Math.min(radiusMeters, 10000));

    const [osmData, ignPlaces, wikiPlaces] = await Promise.all([osmPromise, ignPromise, wikiPromise]);

    return this.processResults(osmData.elements || [], ignPlaces, wikiPlaces, lat, lon);
  },
    // Barrido Oficial IGN España por todos los núcleos dentro del círculo (sin fronteras provinciales ni límite de palabras)
  async fetchIgnDirect(lat, lon, radiusKm) {
    const found = [];
    try {
      const p = 'https:/' + '/';

      // 1. Obtener todos los núcleos de población dentro de tu círculo exacto (aunque crucen varias provincias)
      const scanMeters = Math.min(radiusKm, 80) * 1000;
      const townQuery = `[out:json][timeout:12];node["place"~"city|town|village|hamlet"](around:${scanMeters},${lat},${lon});out body;`;
      let towns = [];
      try {
        const res = await fetch(CONFIG.overpassUrl, {
          method: 'POST',
          body: 'data=' + encodeURIComponent(townQuery)
        });
        const data = await res.json();
        towns = (data.elements || [])
          .map(e => ({
            name: e.tags && e.tags.name,
            d: this.calcDistanceKm(lat, lon, e.lat, e.lon)
          }))
          .filter(t => t.name)
          .sort((a, b) => a.d - b.d)
          .map(t => t.name)
          .slice(0, 14);
      } catch (e) {}

      // Fallback al municipio del pin si Overpass tardase
      if (towns.length === 0) {
        const revMuni = await new Promise((resolve) => {
          const cb = 'ignRev_' + Math.floor(Math.random() * 1000000);
          const s = document.createElement('script');
          const t = setTimeout(() => { delete window[cb]; s.remove(); resolve(''); }, 4000);
          window[cb] = (d) => { clearTimeout(t); delete window[cb]; s.remove(); resolve((d && d.muni) || ''); };
          s.src = `${p}www.cartociudad` + `.es/geocoder/api/geocoder/reverseGeocodeJsonp?lon=${lon}&lat=${lat}&callback=${cb}`;
          s.onerror = () => { clearTimeout(t); delete window[cb]; s.remove(); resolve(''); };
          document.body.appendChild(s);
        });
        if (revMuni) towns.push(revMuni);
      }

      // 2. Consultar al IGN por cada núcleo del círculo SIN restringir por palabras clave (limit=100)
      for (const town of towns) {
        const batch = await new Promise((resolve) => {
          const cb = 'ignDir_' + Math.floor(Math.random() * 1000000);
          const s = document.createElement('script');
          const t = setTimeout(() => { delete window[cb]; s.remove(); resolve([]); }, 5000);
          window[cb] = (data) => {
            clearTimeout(t);
            delete window[cb];
            s.remove();
            resolve(Array.isArray(data) ? data : []);
          };
          s.src = `${p}www.cartociudad` + `.es/geocoder/api/geocoder/candidatesJsonp?q=${encodeURIComponent(town)}&limit=100&callback=${cb}`;
          s.onerror = () => { clearTimeout(t); delete window[cb]; s.remove(); resolve([]); };
          document.body.appendChild(s);
        });

        batch.forEach(item => {
          if (!item || !item.lat || !item.lng) return;
          // Descartar portales urbanos (solo diseminados, parajes, fincas, cortijos, ruinas, monumentos)
          if (item.portalNumber) return;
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

        // Micropausa suave para que el servidor del IGN no corte ninguna consulta
        await new Promise(r => setTimeout(r, 150));
      }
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
  processResults(osmElements, ignPlaces, wikiPlaces, originLat, originLon) {
    const candidates = [];

    osmElements.forEach(el => {
      const hLat = el.lat || (el.center && el.center.lat);
      const hLon = el.lon || (el.center && el.center.lon);
      if (!hLat || !hLon) return;

      const tags = el.tags || {};
      if (
        tags.highway || (tags.landuse && tags.landuse !== 'religious') ||
        tags.natural || tags.waterway || tags.boundary || tags.place ||
        (tags.railway && !['abandoned', 'disused'].includes(tags.railway)) ||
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
        id: el.id, name, lat: hLat, lon: hLon, distance,
        category: category.type, subType: category.subType, label: category.label,
        locality: tags['addr:city'] || tags['addr:town'] || tags['addr:village'] || 'Entorno rural / municipio cercano',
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
    if (tags.historic === 'wreck' || tags.historic === 'aircraft' || tags.historic === 'locomotive' || tags.man_made === 'wreck') {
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
