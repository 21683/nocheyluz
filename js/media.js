const Media = {
  async fetchPhoto(name, lat, lon) {
    try {
      const wikiBase = 'https://' + 'es.wikipedia.org/w/api.php';
      const geoUrl = `${wikiBase}?action=query&generator=geosearch&ggscoord=${lat}|${lon}&ggsradius=500&ggslimit=3&prop=pageimages&piprop=thumbnail&pithumbsize=600&format=json&origin=*`;
      const res = await fetch(geoUrl);
      const data = await res.json();

      if (data.query && data.query.pages) {
        const pages = Object.values(data.query.pages);
        const pageWithImg = pages.find(p => p.thumbnail && p.thumbnail.source);
        if (pageWithImg) return pageWithImg.thumbnail.source;
      }

      if (name && !name.includes('Sin nombre')) {
        const commonsBase = 'https://' + 'commons.wikimedia.org/w/api.php';
        const searchUrl = `${commonsBase}?action=query&generator=search&gsrsearch=${encodeURIComponent(name)}&gsrnamespace=6&gsrlimit=1&prop=imageinfo&iiprop=url&iiurlwidth=600&format=json&origin=*`;
        const res2 = await fetch(searchUrl);
        const data2 = await res2.json();

        if (data2.query && data2.query.pages) {
          const pages2 = Object.values(data2.query.pages);
          if (pages2[0].imageinfo && pages2[0].imageinfo[0].thumburl) {
            return pages2[0].imageinfo[0].thumburl;
          }
        }
      }
    } catch (e) {
      console.warn('No se pudo cargar foto:', e);
    }
    return null;
  },

  getNavigationUrl(lat, lon) {
    const mapsBase = 'https://' + 'https://google.com';
    return `${mapsBase}?api=1&destination=${lat},${lon}&travelmode=driving`;
  }
};

