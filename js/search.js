const Search = {
  async findHitos(lat, lon, radiusKm) {
    const radiusMeters = radiusKm * 1000;

    // Consulta a OpenStreetMap (Overpass API) buscando ruinas, sitios abandonados y monumentos
    const query = `
      [out:json][timeout:25];
      (
        nwr["abandoned"="yes"](around:${radiusMeters},${lat},${lon});
        nwr["ruins"="yes"](around:${radiusMeters},${lat},${lon});
        nwr["building"="ruins"](around:${radiusMeters},${lat},${lon});
        nwr["historic"~"ruins|castle|monastery|church|chapel|tower|fort|archaeological_site|wayside_cross"](around:${radiusMeters},${lat},${lon});
        nwr["amenity"="place_of_worship"](around:${radiusMeters},${lat},${lon});
        nwr["man_made"~"windmill|watermill|lighthouse|tower"](around:${radiusMeters},${lat},${lon});
      );
      out center;
    `;

    const response = await fetch(CONFIG.overpassUrl, {
      method: 'POST',
      body: 'data=' + encodeURIComponent(query)
    });

    if (!response.ok) throw new Error('Error conectando con el servidor de mapas');
    const data = await response.json();

    return this.processResults(data.elements, lat, lon);
  },

  processResults(elements, originLat, originLon) {
    const uniqueMap = new Map();

    elements.forEach(el => {
      const hLat = el.lat || (el.center && el.center.lat);
      const hLon = el.lon || (el.center && el.center.lon);
      if (!hLat || !hLon) return;

      const tags = el.tags || {};
      const name = tags.name || tags['name:es'] || this.guessName(tags);
      const category = this.classify(tags);
      const distance = this.calcDistanceKm(originLat, originLon, hLat, hLon);

      // Evitar duplicados muy cercanos con el mismo nombre
      const key = `${name}-${hLat.toFixed(3)}-${hLon.toFixed(3)}`;
      if (!uniqueMap.has(key)) {
        uniqueMap.set(key, {
          id: el.id,
          name: name,
          lat: hLat,
          lon: hLon,
          distance: distance,
          category: category.type,
          label: category.label,
          access: tags.access || 'Público / Sin especificar',
          description: tags.description || tags.note || 'Sin notas adicionales en el mapa.'
        });
      }
    });

    // Ordenar del más cercano al más lejano
    return Array.from(uniqueMap.values()).sort((a, b) => a.distance - b.distance);
  },

  classify(tags) {
    if (tags.abandoned === 'yes' || tags.ruins === 'yes' || tags.building === 'ruins' || tags.historic === 'ruins') {
      return { type: 'abandoned', label: '🏚️ Ruina / Abandonado' };
    }
    if (tags.historic === 'castle' || tags.historic === 'fort') {
      return { type: 'historic', label: '🏰 Castillo / Fortaleza' };
    }
    if (tags.amenity === 'place_of_worship' || tags.historic === 'church' || tags.historic === 'chapel' || tags.historic === 'monastery') {
      return { type: 'historic', label: '⛪ Iglesia / Ermita / Monasterio' };
    }
    return { type: 'historic', label: '🗿 Monumento / Hito' };
  },

  guessName(tags) {
    if (tags.abandoned === 'yes' || tags.ruins === 'yes') return 'Edificio en ruinas (Sin nombre)';
    if (tags.historic === 'chapel') return 'Ermita (Sin nombre)';
    if (tags.historic === 'church' || tags.amenity === 'place_of_worship') return 'Iglesia / Templo (Sin nombre)';
    if (tags.historic === 'castle') return 'Castillo / Torre (Sin nombre)';
    return 'Hito catalogado (Sin nombre)';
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
