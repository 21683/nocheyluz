const P_URL = 'https:/' + '/';
const IGN_TOPO = 'www.ign' + '.es/wmts/mapa-raster?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=MTN&STYLE=default&FORMAT=image/jpeg&TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}';
const SAT_PATH = 'server.arcgisonline' + '.c' + 'om/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const OSM_PATH = '.tile.openstreetmap' + '.org/{z}/{x}/{y}.png';

const CONFIG = {
  defaultCenter: [-4.8492, 37.3567], // Centrado en Herrera / Castillo de Alhonoz
  defaultZoom: 12,
  defaultRadiusKm: 15,
  overpassUrl: P_URL + 'overpass-' + 'api.de/api/interpreter',

  mapStyle: {
    version: 8,
    sources: {
      'ign-tiles': {
        type: 'raster',
        tiles: [P_URL + IGN_TOPO],
        tileSize: 256,
        maxzoom: 18,
        attribution: '© Instituto Geográfico Nacional (IGN)'
      },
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
        attribution: '© Esri / PNOA Satellite'
      }
    },
    layers: [
      {
        id: 'osm-tiles-layer',
        type: 'raster',
        source: 'osm-tiles',
        minzoom: 0,
        maxzoom: 24
      },
      {
        id: 'ign-tiles-layer',
        type: 'raster',
        source: 'ign-tiles',
        minzoom: 0,
        maxzoom: 24,
        layout: { visibility: 'none' }
      },
      {
        id: 'sat-tiles-layer',
        type: 'raster',
        source: 'sat-tiles',
        minzoom: 0,
        maxzoom: 24,
        layout: { visibility: 'none' }
      }
    ]
  }
};

