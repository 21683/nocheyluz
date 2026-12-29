const P_URL = 'https:/' + '/';
const CARTO_PATH = '.basemaps.cartocdn' + '.c' + 'om/dark_all/{z}/{x}/{y}.png';

const CONFIG = {
  defaultCenter: [-3.7038, 40.4168],
  defaultZoom: 6,
  defaultRadiusKm: 15,
  overpassUrl: P_URL + 'overpass-' + 'api.de/api/interpreter',

  mapStyle: {
    version: 8,
    sources: {
      'osm-dark': {
        type: 'raster',
        tiles: [
          P_URL + 'a' + CARTO_PATH,
          P_URL + 'b' + CARTO_PATH,
          P_URL + 'c' + CARTO_PATH
        ],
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

