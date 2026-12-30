const Astro = {
  getAstroData(lat, lon, targetDate = new Date()) {
    const sunTimes = SunCalc.getTimes(targetDate, lat, lon);
    const moonTimes = SunCalc.getMoonTimes(targetDate, lat, lon);
    const moonIllum = SunCalc.getMoonIllumination(targetDate);

    const sunrisePos = sunTimes.sunrise ? SunCalc.getPosition(sunTimes.sunrise, lat, lon) : null;
    const sunsetPos = sunTimes.sunset ? SunCalc.getPosition(sunTimes.sunset, lat, lon) : null;
    const moonrisePos = moonTimes.rise ? SunCalc.getMoonPosition(moonTimes.rise, lat, lon) : null;
    const moonsetPos = moonTimes.set ? SunCalc.getMoonPosition(moonTimes.set, lat, lon) : null;

    const srDeg = sunrisePos ? this.radToNum(sunrisePos.azimuth) : null;
    const ssDeg = sunsetPos ? this.radToNum(sunsetPos.azimuth) : null;
    const mrDeg = moonrisePos ? this.radToNum(moonrisePos.azimuth) : null;
    const msDeg = moonsetPos ? this.radToNum(moonsetPos.azimuth) : null;

    const phaseInfo = this.getPhaseName(moonIllum.phase, moonIllum.fraction);

    return {
      sunrise: this.formatTime(sunTimes.sunrise),
      sunriseAz: srDeg !== null ? `${srDeg}°` : '--',
      sunriseDeg: srDeg,
      sunset: this.formatTime(sunTimes.sunset),
      sunsetAz: ssDeg !== null ? `${ssDeg}°` : '--',
      sunsetDeg: ssDeg,
      moonrise: this.formatTime(moonTimes.rise),
      moonriseAz: mrDeg !== null ? `${mrDeg}°` : '--',
      moonriseDeg: mrDeg,
      moonset: this.formatTime(moonTimes.set),
      moonsetAz: msDeg !== null ? `${msDeg}°` : '--',
      moonsetDeg: msDeg,
      moonPhase: `${phaseInfo.icon} ${phaseInfo.name} (${Math.round(moonIllum.fraction * 100)}%)`
    };
  },

  getPhaseName(phase, fraction) {
    if (fraction < 0.03) return { icon: '🌑', name: 'Luna Nueva' };
    if (fraction > 0.97) return { icon: '🌕', name: 'Luna Llena' };
    if (phase < 0.22) return { icon: '🌒', name: 'Creciente' };
    if (phase < 0.28) return { icon: '🌓', name: 'Cuarto Creciente' };
    if (phase < 0.48) return { icon: '🌔', name: 'Gibosa Creciente' };
    if (phase < 0.72) return { icon: '🌖', name: 'Gibosa Menguante' };
    if (phase < 0.78) return { icon: '🌗', name: 'Cuarto Menguante' };
    return { icon: '🌘', name: 'Menguante' };
  },

  formatTime(dateObj) {
    if (!dateObj || isNaN(dateObj)) return 'No hoy';
    return dateObj.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  },

  radToNum(rad) {
    const deg = (rad * 180 / Math.PI) + 180;
    return Math.round(deg % 360);
  }
};
