const Geocoder = {
  async searchPlace(query) {
    if (!query || query.trim().length < 2) return [];
    const p = 'https:/' + '/';
    const url = `${p}nominatim.openstreetmap` + `.org/search?format=json&q=${encodeURIComponent(query)}&limit=5&addressdetails=1`;

    try {
      const res = await fetch(url, {
        headers: { 'Accept-Language': 'es' }
      });
      return await res.json();
    } catch (e) {
      console.error('Error buscando lugar:', e);
      return [];
    }
  }
};
