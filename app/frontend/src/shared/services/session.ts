export interface SessionUser {
    id: string;
    nombre: string;
    email: string;
    rol: 'ADMIN' | 'EDITOR';
}

export async function readSession(signal?: AbortSignal): Promise<SessionUser | null> {
    const response = await fetch('/api/auth/session', { cache: 'no-store', signal });
    if (response.status === 401 || response.status === 403) return null;
    if (!response.ok) throw new Error('No se pudo verificar la sesión');
    const { user } = await response.json();
    return user;
}

export async function closeSession() {
    const response = await fetch('/api/auth/session', { method: 'DELETE' });
    if (!response.ok) throw new Error('No se pudo cerrar la sesión');
}
