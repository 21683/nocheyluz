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
    const blacklist = this.getBlacklist();
    const p = 'https:/' + '/';

    try {
      // Buscar únicamente 1 foto geolocalizada exacta (< 250m) en Wikipedia
      const wikiApi = p + 'es.wiki' + 'pedia.org/w/api.php';
      const geoUrl = `${wikiApi}?action=query&generator=geosearch&ggscoord=${lat}|${lon}&ggsradius=250&ggslimit=1&prop=pageimages&piprop=thumbnail&pithumbsize=1000&format=json&origin=*`;
      const res = await fetch(geoUrl);
      const data = await res.json();

      if (data.query && data.query.pages) {
        const pg = Object.values(data.query.pages)[0];
        const src = pg && pg.thumbnail && pg.thumbnail.source;
        if (src && !blacklist.includes(src) && !src.endsWith('.svg')) {
          return [src];
        }
      }
    } catch (e) {
      console.warn('Error buscando foto:', e);
    }

    return [];
  },

  getNavigationUrl(lat, lon) {
    const p = 'https:/' + '/';
    const gMaps = p + 'www.google' + '.c' + 'om/maps/dir/';
    return `${gMaps}?api=1&destination=${lat},${lon}&travelmode=driving`;
  }
};
