const P_URL = 'https:/' + '/';
const OSM_PATH = '.tile.openstreetmap' + '.org/{z}/{x}/{y}.png';
const SAT_PATH = 'server.arcgisonline' + '.c' + 'om/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

const CONFIG = {
  defaultCenter: [-5.6416, 37.4712], // Centrado en Carmona / Sevilla por defecto
  defaultZoom: 11,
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
        maxzoom: 19,
        attribution: '© OpenStreetMap'
      },
      'sat-tiles': {
        type: 'raster',
        tiles: [P_URL + SAT_PATH],
        tileSize: 256,
        maxzoom: 19,
        attribution: '© Esri Satellite'
      }
    },
    layers: [
      {
        id: 'osm-tiles-layer',
        type: 'raster',
        source: 'osm-tiles',
        minzoom: 0,
        maxzoom: 22 // Permite hacer zoom hasta el suelo estirando la imagen sin apagarse
      },
      {
        id: 'sat-tiles-layer',
        type: 'raster',
        source: 'sat-tiles',
        minzoom: 0,
        maxzoom: 22,
        layout: {
          visibility: 'none' // Se activa con el botón Satélite
        }
      }
    ]
  }
};

