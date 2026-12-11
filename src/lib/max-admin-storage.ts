type SecureStorage = {
  getItem(key: string): Promise<{ value?: string | null }>;
  setItem(key: string, value: string): Promise<{ status: string }>;
  removeItem(key: string): Promise<{ status: string }>;
};
type Bridge = { platform?: string; SecureStorage?: SecureStorage };
type BrowserWindow = Window & { WebApp?: Bridge };
type TabStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function isMaxAdminLaunch(location: Pick<Location, 'pathname' | 'hash'>) {
  if (!/^\/(?:admin(?:\/|$)|login\/?$)/.test(location.pathname)) return false;
  const launch = new URLSearchParams(location.hash.slice(1));
  return launch.has('WebAppData') && /^(ios|android)$/.test(launch.get('WebAppPlatform') ?? '');
}

function bounded<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('MAX storage timeout')), ms);
    promise.then(resolve, reject).finally(() => clearTimeout(timeout));
  });
}

function bridgeFor(w: BrowserWindow): Promise<SecureStorage | null> {
  const mobileStorage = () => {
    const bridge = w.WebApp;
    const native = bridge?.SecureStorage;
    return /^(ios|android)$/.test(bridge?.platform ?? '') &&
      native && typeof native.getItem === 'function' && typeof native.setItem === 'function' &&
      typeof native.removeItem === 'function' ? native : null;
  };
  if (!isMaxAdminLaunch(w.location)) return Promise.resolve(null);
  const existing = mobileStorage();
  if (existing) return Promise.resolve(existing);
  return new Promise((resolve) => {
    const script = w.document.createElement('script');
    const timer = w.setTimeout(() => {
      script.remove();
      resolve(null);
    }, 3500);
    const finish = (storage: SecureStorage | null) => {
      w.clearTimeout(timer);
      resolve(storage);
    };
    script.src = 'https://st.max.ru/js/max-web-app.js';
    script.referrerPolicy = 'no-referrer';
    script.onload = () => finish(mobileStorage());
    script.onerror = () => finish(null);
    w.document.head.appendChild(script);
  });
}

// Supabase continues to issue and revoke the session. MAX only keeps that
// session on the same device/account; it never replaces password or role checks.
export function makeAdminStorage(tab: TabStorage, native: Promise<SecureStorage | null>, ms = 3000) {
  const shadow = new Map<string, string | null>();
  const getTab = (key: string) => {
    try { return tab.getItem(key); } catch { return null; }
  };
  const saveTab = (key: string, value: string | null) => {
    try {
      if (value === null) tab.removeItem(key);
      else tab.setItem(key, value);
    } catch { /* Memory still supports the current view. */ }
  };
  const deviceKey = (key: string) => 'nedelko.max.' + key;
  return {
    async getItem(key: string) {
      if (shadow.has(key)) return shadow.get(key) ?? null;
      const store = await native;
      if (store) {
        try {
          const result = await bounded(store.getItem(deviceKey(key)), ms);
          if (typeof result?.value === 'string' && result.value) return result.value;
        } catch { /* Still allow normal login if the bridge is not responding. */ }
      }
      return getTab(key);
    },
    async setItem(key: string, value: string) {
      shadow.set(key, value);
      saveTab(key, value);
      const store = await native;
      if (store) {
        try {
          if ((await bounded(store.setItem(deviceKey(key), value), ms)).status === 'updated') {
            saveTab(key, null);
          }
        } catch { /* No persistent browser storage as a fallback. */ }
      }
    },
    async removeItem(key: string) {
      shadow.set(key, null);
      saveTab(key, null);
      const store = await native;
      if (store) {
        try {
          await bounded(store.removeItem(deviceKey(key)), ms);
        } catch { /* Supabase sign-out revokes the refresh token. */ }
      }
    },
  };
}

export function browserAdminStorage(w: BrowserWindow) {
  const currentTab: TabStorage = {
    getItem: (key) => w.sessionStorage.getItem(key),
    setItem: (key, value) => w.sessionStorage.setItem(key, value),
    removeItem: (key) => w.sessionStorage.removeItem(key),
  };
  return makeAdminStorage(currentTab, bridgeFor(w));
}
