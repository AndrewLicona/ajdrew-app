'use client';

import { useEffect, useState } from 'react';
import { ArrowUpRight, Loader2 } from 'lucide-react';

type Provider = 'discord' | 'facebook';

interface Page {
    id: string;
    name: string;
}

const results: Record<string, string> = {
    connected: 'Conexión guardada.',
    cancelled: 'Cancelaste la autorización. Puedes volver a intentarlo.',
    no_pages: 'Facebook no devolvió páginas con permiso para publicar. Revisa qué páginas autorizaste.',
    error: 'La plataforma no completó la conexión. Vuelve a intentarlo.',
};

export function SocialOAuthConnect({ provider }: { provider: Provider }) {
    const endpoint = '/api/admin/social/connect/' + provider;
    const label = provider === 'discord' ? 'Discord' : 'Facebook';
    const [available, setAvailable] = useState<boolean | null>(null);
    const [message, setMessage] = useState('');
    const [pages, setPages] = useState<Page[]>([]);
    const [pageId, setPageId] = useState('');
    const [pending, setPending] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        const options = { signal: controller.signal, cache: 'no-store' as const };
        const result = new URLSearchParams(window.location.search).get('oauth');
        if (result && Object.hasOwn(results, result)) setMessage(results[result]);

        async function checkAvailability() {
            try {
                const response = await fetch(endpoint + '/availability', options);
                if (!response.ok) throw new Error();
                const settings = await response.json();
                setAvailable(settings.available === true);
            } catch {
                if (!controller.signal.aborted) setMessage('No se pudo verificar la conexión automática.');
            }
        }

        async function loadPages() {
            try {
                const response = await fetch(endpoint + '/pages', options);
                if (!response.ok) throw new Error();
                const candidates: Page[] = await response.json();
                setPages(candidates);
                if (!candidates.length) setMessage(results.no_pages);
            } catch {
                if (!controller.signal.aborted) setMessage('La autorización venció. Vuelve a conectar Facebook.');
            }
        }

        void checkAvailability();
        if (provider === 'facebook' && result === 'choose') void loadPages();
        return () => controller.abort();
    }, [endpoint, provider]);

    async function authorize() {
        setPending(true);
        setMessage('');
        try {
            const response = await fetch(endpoint + '/start', { method: 'POST' });
            if (!response.ok) throw new Error();
            const { url } = await response.json();
            window.location.assign(url);
        } catch {
            setMessage('No se pudo abrir la autorización de ' + label + '.');
            setPending(false);
        }
    }

    async function connectPage() {
        setPending(true);
        setMessage('');
        try {
            const response = await fetch(endpoint + '/select', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ pageId }),
            });
            if (!response.ok) throw new Error();
            window.location.replace('/admin/facebook?oauth=connected');
        } catch {
            setMessage('No se pudo guardar la página. Vuelve a conectar Facebook si venció la autorización.');
            setPending(false);
        }
    }

    return (
        <div className="space-y-4">
            <button type="button" onClick={authorize} disabled={available !== true || pending}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-500 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-600 disabled:opacity-60">
                {pending ? <Loader2 size={17} className="animate-spin" /> : <ArrowUpRight size={17} />}
                Conectar con {label}
            </button>
            {available === false && <p className="max-w-xs text-xs text-zinc-400">La conexión automática aún requiere configuración en el servidor.</p>}
            {message && <p role="status" className="max-w-xs text-sm text-zinc-200">{message}</p>}
            {pages.length > 0 && (
                <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); void connectPage(); }}>
                    <label className="grid gap-1 text-sm text-zinc-200" htmlFor="facebook-page-oauth">
                        Elige la página que quieres conectar
                        <select required value={pageId} onChange={event => setPageId(event.target.value)}
                            id="facebook-page-oauth" className="rounded-lg border border-white/20 bg-zinc-900 px-3 py-2 text-white">
                            <option value="">Selecciona una página</option>
                            {pages.map(page => <option key={page.id} value={page.id}>{page.name}</option>)}
                        </select>
                    </label>
                    <button type="submit" disabled={!pageId || pending}
                        className="rounded-lg bg-white px-4 py-2 text-sm font-bold text-zinc-900 disabled:opacity-60">
                        Guardar página
                    </button>
                </form>
            )}
        </div>
    );
}
