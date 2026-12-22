'use client';

import { Suspense, useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { readSession, type SessionUser } from '@/shared/services/session';
import { rememberStudioRequest } from '@/shared/services/studioRequest';

const PRIMARY = 'w-full rounded-xl bg-emerald-300 px-4 py-3 font-bold text-emerald-950 enabled:hover:bg-emerald-200 disabled:opacity-60';

function Authorization() {
    const params = useSearchParams();
    const router = useRouter();
    const [user, setUser] = useState<SessionUser | null>();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const port = Number(params.get('port'));
    const state = params.get('state') ?? '';
    const challenge = params.get('challenge') ?? '';
    const valid = Number.isInteger(port) && port >= 1024 && port <= 65535
        && /^[\w-]{43}$/.test(state) && /^[\w-]{43}$/.test(challenge);

    useEffect(() => {
        const controller = new AbortController();
        readSession(controller.signal).then(setUser).catch(() => {
            if (!controller.signal.aborted) setError('No se pudo verificar la sesión. Recarga la página.');
        });
        return () => controller.abort();
    }, []);

    function signIn() {
        rememberStudioRequest();
        router.push('/login');
    }

    async function authorize() {
        setBusy(true);
        setError('');
        try {
            const response = await fetch('/api/auth/desktop/authorize', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ challenge }),
            });
            if (response.status === 401) {
                setUser(null);
                setBusy(false);
                return;
            }
            if (!response.ok) throw new Error();
            const { code } = await response.json();
            // Solo se vuelve al propio equipo, donde AJDREW Studio espera la respuesta.
            window.location.replace(`http://127.0.0.1:${port}/?${new URLSearchParams({ code, state })}`);
        } catch {
            setError('No se pudo autorizar. Inténtalo de nuevo.');
            setBusy(false);
        }
    }

    if (!valid) return <p className="text-zinc-300">Abre AJDREW Studio y pulsa «Conectar con AJDREW».</p>;
    return (
        <div className="space-y-5">
            {user === undefined && !error && <p role="status" className="text-zinc-300">Verificando sesión…</p>}
            {user === null && (
                <>
                    <p className="text-zinc-300">Inicia sesión y volverás aquí para autorizar Studio.</p>
                    <button type="button" onClick={signIn} className={PRIMARY}>Iniciar sesión</button>
                </>
            )}
            {user && (
                <>
                    <p className="text-zinc-300">
                        Studio podrá publicar y programar en las páginas de Facebook conectadas a AJDREW con la cuenta
                        de <strong className="text-white">{user.nombre}</strong>.
                    </p>
                    <button type="button" onClick={authorize} disabled={busy} className={PRIMARY}>
                        {busy ? 'Conectando…' : 'Autorizar AJDREW Studio'}
                    </button>
                    <p className="text-sm text-zinc-400">Autoriza solo si acabas de pulsar «Conectar con AJDREW» en tu PC.</p>
                </>
            )}
            {error && <p role="alert" className="rounded-lg border border-red-400/25 bg-red-400/10 px-3 py-2 text-sm text-red-200">{error}</p>}
        </div>
    );
}

export default function ConnectStudioPage() {
    return (
        <main className="grid min-h-svh place-items-center bg-[#080e0b] p-6 text-white">
            <div className="w-full max-w-md">
                <Image src="/LOGO-AJDREW.png" alt="" width={72} height={72} priority className="mb-5 size-18 object-contain" />
                <h1 className="mb-4 text-3xl font-black leading-tight">Conectar AJDREW Studio</h1>
                <Suspense fallback={<p className="text-zinc-300">Cargando…</p>}><Authorization /></Suspense>
            </div>
        </main>
    );
}
