const Media = {
  BLACKLIST_KEY: 'nocheyluz_hidden_photos',

  getBlacklist() {
    try {
      return JSON.parse(localStorage.getItem(this.BLACKLIST_KEY)) || [];
    } catch {
      return [];
    }
  },

  hideWebPhoto(url) {
    const list = this.getBlacklist();
    if (!list.includes(url)) {
      list.push(url);
      localStorage.setItem(this.BLACKLIST_KEY, JSON.stringify(list));
    }
  },

  async fetchPhotos(name, lat, lon) {
    const photos = [];
    const blacklist = this.getBlacklist();
    const p = 'https:/' + '/';

    try {
      // 1. Buscar imagen principal del artículo exacto en Wikipedia (radio 350m)
      const wikiApi = p + 'es.wiki' + 'pedia.org/w/api.php';
      const geoUrl = `${wikiApi}?action=query&generator=geosearch&ggscoord=${lat}|${lon}&ggsradius=350&ggslimit=1&prop=pageimages&piprop=thumbnail&pithumbsize=1000&format=json&origin=*`;
      const res = await fetch(geoUrl);
      const data = await res.json();

      if (data.query && data.query.pages) {
        Object.values(data.query.pages).forEach(pg => {
          const src = pg.thumbnail && pg.thumbnail.source;
          if (src && !blacklist.includes(src) && !photos.includes(src)) {
            photos.push(src);
          }
        });
      }

      // 2. Si no hubo por GPS, buscar 1 foto principal por nombre exacto en Wikipedia
      if (photos.length === 0 && name && !name.includes('Sin nombre') && !name.includes('abandonada')) {
        const cleanName = name.replace('⭐ ', '').trim();
        const searchUrl = `${wikiApi}?action=query&generator=search&gsrsearch=${encodeURIComponent(cleanName)}&gsrlimit=1&prop=pageimages&piprop=thumbnail&pithumbsize=1000&format=json&origin=*`;
        const res2 = await fetch(searchUrl);
        const data2 = await res2.json();

        if (data2.query && data2.query.pages) {
          Object.values(data2.query.pages).forEach(pg => {
            const src = pg.thumbnail && pg.thumbnail.source;
            if (src && !blacklist.includes(src) && !photos.includes(src)) {
              photos.push(src);
            }
          });
        }
      }
    } catch (e) {
      console.warn('Error buscando fotos:', e);
    }

    return photos.slice(0, 1);
  },

  getNavigationUrl(lat, lon) {
    const p = 'https:/' + '/';
    const gMaps = p + 'www.google' + '.c' + 'om/maps/dir/';
    return `${gMaps}?api=1&destination=${lat},${lon}&travelmode=driving`;
  }
};
