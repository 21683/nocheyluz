const TILE_HOST_A = 'https://' + 'https://cartocdn.com{z}/{x}/{y}.png';
const TILE_HOST_B = 'https://' + 'https://cartocdn.com{z}/{x}/{y}.png';
const TILE_HOST_C = 'https://' + 'https://cartocdn.com{z}/{x}/{y}.png';

const CONFIG = {
  defaultCenter: [-3.7038, 40.4168],
  defaultZoom: 6,
  defaultRadiusKm: 15,
  overpassUrl: 'https://' + 'overpass-api.de/api/interpreter',

  mapStyle: {
    version: 8,
    sources: {
      'osm-dark': {
        type: 'raster',
        tiles: [TILE_HOST_A, TILE_HOST_B, TILE_HOST_C],
        tileSize: 256,
        attribution: '© OpenStreetMap © CARTO'
      }
    },
    layers: [
      {
        id: 'osm-dark-layer',
        type: 'raster',
        source: 'osm-dark',
        minzoom: 0,
        maxzoom: 19
      }
    ]
  }
};
