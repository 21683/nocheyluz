const SOS = {
  holdTimer: null,
  holdDuration: 3000, // 3 segundos pulsado para desbloquear
  currentCoords: null,

  init() {
    const btnOpen = document.getElementById('btn-open-sos');
    const btnClose = document.getElementById('btn-close-sos');
    const holdBtn = document.getElementById('sos-hold-btn');

    if (!btnOpen || !holdBtn) return;

    btnOpen.addEventListener('click', () => {
      this.resetPanel();
      UI.showScreen('screen-sos');
    });

    btnClose.addEventListener('click', () => {
      this.cancelHold();
      UI.showScreen('screen-map');
    });

    // Eventos táctiles y de ratón para mantener pulsado 3 segundos
    const startHold = (e) => {
      e.preventDefault();
      holdBtn.classList.add('holding');
      this.holdTimer = setTimeout(() => {
        this.unlockSOS();
      }, this.holdDuration);
    };

    const endHold = () => this.cancelHold();

    holdBtn.addEventListener('mousedown', startHold);
    holdBtn.addEventListener('touchstart', startHold);
    holdBtn.addEventListener('mouseup', endHold);
    holdBtn.addEventListener('mouseleave', endHold);
    holdBtn.addEventListener('touchend', endHold);
  },

  cancelHold() {
    clearTimeout(this.holdTimer);
    const holdBtn = document.getElementById('sos-hold-btn');
    if (holdBtn) holdBtn.classList.remove('holding');
  },

  resetPanel() {
    this.cancelHold();
    document.getElementById('sos-lock-box').classList.remove('hidden');
    document.getElementById('sos-actions-box').classList.add('hidden');
  },

  unlockSOS() {
    document.getElementById('sos-lock-box').classList.add('hidden');
    document.getElementById('sos-actions-box').classList.remove('hidden');

    const coordsDisplay = document.getElementById('sos-coords-text');
    coordsDisplay.textContent = 'Obteniendo satélites GPS...';

    if (!navigator.geolocation) {
      coordsDisplay.textContent = 'GPS no disponible en este dispositivo.';
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, altitude, accuracy } = pos.coords;
        this.currentCoords = { lat: latitude, lon: longitude };

        const altText = altitude ? `${Math.round(altitude)} m` : 'N/D';
        coordsDisplay.innerHTML = `
          <strong>Lat:</strong> ${latitude.toFixed(6)}<br>
          <strong>Lon:</strong> ${longitude.toFixed(6)}<br>
          <span style="font-size:0.85rem; color:#9ca3af;">Altitud: ${altText} • Precisión: ±${Math.round(accuracy)} m</span>
        `;

        this.setupLinks(latitude, longitude);
      },
      () => {
        coordsDisplay.textContent = 'No se pudo fijar GPS. Sal a cielo abierto e inténtalo de nuevo.';
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  },

  setupLinks(lat, lon) {
    const p = 'https:/' + '/';
    const mapLink = `${p}www.google` + `.c` + `om/maps?q=${lat},${lon}`;
    const msg = `⚠️ ALERTA NOCHEYLUZ: Necesito ayuda. Mi ubicación GPS exacta es: ${lat.toFixed(6)}, ${lon.toFixed(6)} - Ver mapa: ${mapLink}`;
    const encodedMsg = encodeURIComponent(msg);

    // Enlace WhatsApp (sin número fijo para elegir el grupo o colega al instante)
    document.getElementById('sos-whatsapp').href = `${p}api.whatsapp` + `.c` + `om/send?text=${encodedMsg}`;

    // Enlace SMS estándar (no requiere datos móviles)
    document.getElementById('sos-sms').href = `sms:?body=${encodedMsg}`;
  }
};
