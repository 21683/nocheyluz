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
      // 1. Buscar imágenes cercanas en Wikipedia en español (radio 600m)
      const wikiApi = p + 'es.wiki' + 'pedia.org/w/api.php';
      const geoUrl = `${wikiApi}?action=query&generator=geosearch&ggscoord=${lat}|${lon}&ggsradius=600&ggslimit=5&prop=pageimages&piprop=thumbnail&pithumbsize=1000&format=json&origin=*`;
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

      // 2. Buscar fotos por nombre en Wikimedia Commons
      if (name && !name.includes('Sin nombre') && !name.includes('abandonada')) {
        const cleanName = name.replace('⭐ ', '');
        const commonsApi = p + 'commons.wiki' + 'media.org/w/api.php';
        const searchUrl = `${commonsApi}?action=query&generator=search&gsrsearch=${encodeURIComponent(cleanName)}&gsrnamespace=6&gsrlimit=6&prop=imageinfo&iiprop=url&iiurlwidth=1000&format=json&origin=*`;
        const res2 = await fetch(searchUrl);
        const data2 = await res2.json();

        if (data2.query && data2.query.pages) {
          Object.values(data2.query.pages).forEach(pg => {
            const url = pg.imageinfo && pg.imageinfo[0] && pg.imageinfo[0].thumburl;
            if (url && !blacklist.includes(url) && !url.endsWith('.svg') && !url.endsWith('.pdf') && !photos.includes(url)) {
              photos.push(url);
            }
          });
        }
      }
    } catch (e) {
      console.warn('Error buscando fotos:', e);
    }

    return photos.slice(0, 6);
  },

  getNavigationUrl(lat, lon) {
    const p = 'https:/' + '/';
    const gMaps = p + 'www.google' + '.c' + 'om/maps/dir/';
    return `${gMaps}?api=1&destination=${lat},${lon}&travelmode=driving`;
  }
};
