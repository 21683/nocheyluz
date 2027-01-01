const Favorites = {
  STORAGE_KEY: 'nocheyluz_favorites_v1',

  getAll() {
    try {
      return JSON.parse(localStorage.getItem(this.STORAGE_KEY)) || [];
    } catch {
      return [];
    }
  },

  isFavorite(hito) {
    const list = this.getAll();
    return list.some(f => f.name === hito.name && Math.abs(f.lat - hito.lat) < 0.001);
  },

  toggle(hito) {
    let list = this.getAll();
    const exists = this.isFavorite(hito);

    if (exists) {
      list = list.filter(f => !(f.name === hito.name && Math.abs(f.lat - hito.lat) < 0.001));
    } else {
      // Guardamos copia ligera (sin base64 gigante si ya está en Firebase)
      const copy = { ...hito };
      if (copy.category === 'community') {
        delete copy.customPhotos;
        delete copy.customPhoto;
      }
      list.push(copy);
    }

    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(list));
    return !exists;
  }
};
