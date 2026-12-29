const P_URL = 'https:/' + '/';
const OSM_PATH = '.tile.openstreetmap' + '.org/{z}/{x}/{y}.png';

const CONFIG = {
  defaultCenter: [-3.7038, 40.4168],
  defaultZoom: 6,
  defaultRadiusKm: 15,
  overpassUrl: P_URL + 'overpass-' + 'api.de/api/interpreter',

  mapStyle: {
    version: 8,
    sources: {
      'osm-tiles': {
        type: 'raster',
        tiles: [
          P_URL + 'a' + OSM_PATH,
          P_URL + 'b' + OSM_PATH,
          P_URL + 'c' + OSM_PATH
        ],
        tileSize: 256,
        attribution: '© OpenStreetMap contributors'
      }
    },
    layers: [
      {
        id: 'osm-tiles-layer',
        type: 'raster',
        source: 'osm-tiles',
        minzoom: 0,
        maxzoom: 19
      }
    ]
  }
};
