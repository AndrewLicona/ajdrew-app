const KEY = 'ajdrew-studio-request';
const LIFETIME = 5 * 60 * 1000;

/** Recuerda en esta pestaña la solicitud de AJDREW Studio mientras el usuario inicia sesión. */
export function rememberStudioRequest() {
    sessionStorage.setItem(KEY, JSON.stringify({ url: window.location.pathname + window.location.search, at: Date.now() }));
}

export function takeStudioRequest(): string | null {
    const saved = sessionStorage.getItem(KEY);
    if (!saved) return null;
    sessionStorage.removeItem(KEY);
    const { url, at } = JSON.parse(saved);
    return Date.now() - at < LIFETIME && String(url).startsWith('/conectar-studio?') ? url : null;
}
