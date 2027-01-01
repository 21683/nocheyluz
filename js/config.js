const P_URL = 'https:/' + '/';
const PNOA_ORTO = 'www.ign' + '.es/wmts/pnoa-ma?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=OI.OrthoimageCoverage&STYLE=default&FORMAT=image/jpeg&TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}';
const IGN_BASE = 'www.ign' + '.es/wmts/ign-base?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=IGNBaseOrto&STYLE=default&FORMAT=image/png&TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}';
const IGN_TOPO = 'www.ign' + '.es/wmts/mapa-raster?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=MTN&STYLE=default&FORMAT=image/jpeg&TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}';
const OSM_PATH = '.tile.openstreetmap' + '.org/{z}/{x}/{y}.png';
const LIGHT_POLL = 'gibs.earthdata.nasa' + '.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png';

const CONFIG = {
  defaultCenter: [-4.8492, 37.3567], // Herrera / Castillo de Alhonoz
  defaultZoom: 13,
  defaultRadiusKm: 15,
  overpassUrl: P_URL + 'overpass-' + 'api.de/api/interpreter',

  mapStyle: {
    version: 8,
    sources: {
      'pnoa-tiles': {
        type: 'raster',
        tiles: [P_URL + PNOA_ORTO],
        tileSize: 256,
        maxzoom: 20,
        attribution: '© PNOA - IGN España'
      },
      'ign-labels': {
        type: 'raster',
        tiles: [P_URL + IGN_BASE],
        tileSize: 256,
        maxzoom: 20
      },
      'ign-topo': {
        type: 'raster',
        tiles: [P_URL + IGN_TOPO],
        tileSize: 256,
        maxzoom: 18,
        attribution: '© MTN - IGN España'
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
          'light-tiles': {
        type: 'raster',
        tiles: [P_URL + LIGHT_POLL],
        tileSize: 256,
        maxzoom: 8,
        attribution: '© NASA Black Marble (Contaminación Lumínica)'
      },
      'terrain-dem': {
        type: 'raster-dem',
        tiles: [P_URL + 's3.amazonaws' + '.c' + 'om/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
        encoding: 'terrarium',
        tileSize: 256,
        maxzoom: 15
      }
    },

    layers: [
      {
        id: 'pnoa-layer',
        type: 'raster',
        source: 'pnoa-tiles',
        minzoom: 0,
        maxzoom: 24
      },
      {
        id: 'ign-labels-layer',
        type: 'raster',
        source: 'ign-labels',
        minzoom: 0,
        maxzoom: 24
      },
      {
        id: 'ign-topo-layer',
        type: 'raster',
        source: 'ign-topo',
        minzoom: 0,
        maxzoom: 24,
        layout: { visibility: 'none' }
      },
      {
        id: 'osm-tiles-layer',
        type: 'raster',
        source: 'osm-tiles',
        minzoom: 0,
        maxzoom: 24,
        layout: { visibility: 'none' }
      },
      {
        id: 'light-tiles-layer',
        type: 'raster',
        source: 'light-tiles',
        minzoom: 0,
        maxzoom: 24,
        paint: { 'raster-opacity': 0.72 },
        layout: { visibility: 'none' }
      }
    ]
  }
};
