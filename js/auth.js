const AUTH_KEY = 'AIzaSyDoRE9wgxMSZmLbuZReUpfBFilvDhr5NHE';
const AUTH_BASE = 'https:/' + '/identitytoolkit.googleapis' + '.c' + 'om/v1/accounts:';

const Auth = {
  STORAGE_KEY: 'nocheyluz_user_session_v1',
  user: null,
  mode: 'login', // 'login' o 'register'

  init() {
    this.loadSession();
    this.bindEvents();

    if (this.user && this.user.emailVerified) {
      this.unlockApp();
    } else if (this.user && !this.user.emailVerified) {
      this.showVerifyScreen(this.user.email);
    } else {
      this.showAuthScreen();
    }
  },

  loadSession() {
    try {
      this.user = JSON.parse(localStorage.getItem(this.STORAGE_KEY));
    } catch {
      this.user = null;
    }
  },

  saveSession(data) {
    this.user = data;
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(data));
  },

  logout() {
    localStorage.removeItem(this.STORAGE_KEY);
    this.user = null;
    this.showAuthScreen();
  },

  bindEvents() {
    const tabLogin = document.getElementById('tab-auth-login');
    const tabReg = document.getElementById('tab-auth-register');
    const form = document.getElementById('auth-form');
    const btnCheckVerify = document.getElementById('btn-check-verified');
    const btnResend = document.getElementById('btn-resend-verify');
    const btnBackAuth = document.getElementById('btn-auth-logout-verify');

    if (!form) return;

    tabLogin.addEventListener('click', () => {
      this.mode = 'login';
      tabLogin.classList.add('active');
      tabReg.classList.remove('active');
      document.getElementById('btn-auth-submit').textContent = 'Entrar en NocheYLuz';
      document.getElementById('auth-msg').textContent = '';
    });

    tabReg.addEventListener('click', () => {
      this.mode = 'register';
      tabReg.classList.add('active');
      tabLogin.classList.remove('active');
      document.getElementById('btn-auth-submit').textContent = 'Crear cuenta y verificar correo';
      document.getElementById('auth-msg').textContent = '';
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('auth-email').value.trim();
      const password = document.getElementById('auth-pass').value;
      const msgEl = document.getElementById('auth-msg');
      const btn = document.getElementById('btn-auth-submit');

      if (!email || password.length < 6) {
        msgEl.textContent = '⚠️ Usa un correo válido y una contraseña de al menos 6 caracteres.';
        return;
      }

      btn.disabled = true;
      msgEl.textContent = '⏳ Conectando con servidor...';

      try {
        if (this.mode === 'register') {
          await this.registerUser(email, password);
        } else {
          await this.loginUser(email, password);
        }
      } catch (err) {
        msgEl.textContent = '❌ ' + this.translateError(err.message);
      } finally {
        btn.disabled = false;
      }
    });

    if (btnCheckVerify) {
      btnCheckVerify.addEventListener('click', () => this.checkVerificationStatus());
    }
    if (btnResend) {
      btnResend.addEventListener('click', () => this.sendVerificationEmail());
    }
    if (btnBackAuth) {
      btnBackAuth.addEventListener('click', () => this.logout());
    }
  },

  async registerUser(email, password) {
    const res = await fetch(`${AUTH_BASE}signUp?key=${AUTH_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || 'Error al registrar');

    this.saveSession({
      email: data.email,
      localId: data.localId,
      idToken: data.idToken,
      refreshToken: data.refreshToken,
      emailVerified: false
    });

    await this.sendVerificationEmail();
    this.showVerifyScreen(data.email);
  },

  async loginUser(email, password) {
    const res = await fetch(`${AUTH_BASE}signInWithPassword?key=${AUTH_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || 'Error al iniciar sesión');

    // Comprobar si ya tiene el correo verificado
    const info = await this.lookupAccount(data.idToken);
    const verified = !!(info && info.emailVerified);

    this.saveSession({
      email: data.email,
      localId: data.localId,
      idToken: data.idToken,
      refreshToken: data.refreshToken,
      emailVerified: verified
    });

    if (verified) {
      this.unlockApp();
    } else {
      this.showVerifyScreen(data.email);
    }
  },

  async sendVerificationEmail() {
    if (!this.user || !this.user.idToken) return;
    const msgEl = document.getElementById('verify-msg');
    try {
      const res = await fetch(`${AUTH_BASE}sendOobCode?key=${AUTH_KEY}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestType: 'VERIFY_EMAIL', idToken: this.user.idToken })
      });
      if (!res.ok) throw new Error();
      if (msgEl) msgEl.textContent = '📩 Correo enviado. Revisa tu bandeja (y Spam) y pulsa el enlace.';
    } catch {
      if (msgEl) msgEl.textContent = '⚠️ Espera unos segundos antes de reenviar otro correo.';
    }
  },

  async lookupAccount(idToken) {
    const res = await fetch(`${AUTH_BASE}lookup?key=${AUTH_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken })
    });
    const data = await res.json();
    return (data.users && data.users[0]) ? data.users[0] : null;
  },

  async checkVerificationStatus() {
    if (!this.user || !this.user.idToken) return;
    const msgEl = document.getElementById('verify-msg');
    if (msgEl) msgEl.textContent = '⏳ Comprobando verificación...';

    try {
      const info = await this.lookupAccount(this.user.idToken);
      if (info && info.emailVerified) {
        this.saveSession({ ...this.user, emailVerified: true });
        this.unlockApp();
      } else {
        if (msgEl) msgEl.textContent = '⏳ Aún no consta verificado. Abre el enlace que te llegó al correo y vuelve a pulsar.';
      }
    } catch {
      if (msgEl) msgEl.textContent = '⚠️ Sesión caducada, vuelve a entrar con tu correo y contraseña.';
    }
  },

  showAuthScreen() {
    document.getElementById('auth-screen').classList.remove('hidden');
    document.getElementById('auth-form-box').classList.remove('hidden');
    document.getElementById('auth-verify-box').classList.add('hidden');
  },

  showVerifyScreen(email) {
    document.getElementById('auth-screen').classList.remove('hidden');
    document.getElementById('auth-form-box').classList.add('hidden');
    document.getElementById('auth-verify-box').classList.remove('hidden');
    document.getElementById('verify-email-label').textContent = email;
  },

  unlockApp() {
    const scr = document.getElementById('auth-screen');
    if (scr) scr.classList.add('hidden');
  },

  translateError(code) {
    if (code.includes('EMAIL_EXISTS')) return 'Este correo ya está registrado. Pulsa en "Iniciar Sesión".';
    if (code.includes('INVALID_LOGIN_CREDENTIALS') || code.includes('INVALID_PASSWORD') || code.includes('EMAIL_NOT_FOUND')) {
      return 'Correo o contraseña incorrectos.';
    }
    if (code.includes('WEAK_PASSWORD')) return 'La contraseña debe tener al menos 6 caracteres.';
    if (code.includes('INVALID_EMAIL')) return 'El formato del correo no es válido.';
    return code;
  }
};
