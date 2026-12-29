const Astro = {
  getAstroData(lat, lon) {
    const now = new Date();
    
    // Cálculos de Sol y Luna usando la librería SunCalc
    const sunTimes = SunCalc.getTimes(now, lat, lon);
    const moonTimes = SunCalc.getMoonTimes(now, lat, lon);
    const moonIllum = SunCalc.getMoonIllumination(now);

    // Posición (acimut en grados) en el momento de salida y puesta
    const sunrisePos = sunTimes.sunrise ? SunCalc.getPosition(sunTimes.sunrise, lat, lon) : null;
    const sunsetPos = sunTimes.sunset ? SunCalc.getPosition(sunTimes.sunset, lat, lon) : null;
    const moonrisePos = moonTimes.rise ? SunCalc.getMoonPosition(moonTimes.rise, lat, lon) : null;
    const moonsetPos = moonTimes.set ? SunCalc.getMoonPosition(moonTimes.set, lat, lon) : null;

    return {
      sunrise: this.formatTime(sunTimes.sunrise),
      sunriseAz: sunrisePos ? this.radToDeg(sunrisePos.azimuth) : '--',
      sunset: this.formatTime(sunTimes.sunset),
      sunsetAz: sunsetPos ? this.radToDeg(sunsetPos.azimuth) : '--',
      moonrise: this.formatTime(moonTimes.rise),
      moonriseAz: moonrisePos ? this.radToDeg(moonrisePos.azimuth) : '--',
      moonset: this.formatTime(moonTimes.set),
      moonsetAz: moonsetPos ? this.radToDeg(moonsetPos.azimuth) : '--',
      moonPhase: Math.round(moonIllum.fraction * 100) + '%'
    };
  },

  formatTime(dateObj) {
    if (!dateObj || isNaN(dateObj)) return 'No hoy';
    return dateObj.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  },

  // Convierte el ángulo de SunCalc a brújula estándar (0° Norte, 90° Este, 180° Sur, 270° Oeste)
  radToDeg(rad) {
    let deg = (rad * 180 / Math.PI) + 180;
    return Math.round(deg % 360) + '°';
  }
};
