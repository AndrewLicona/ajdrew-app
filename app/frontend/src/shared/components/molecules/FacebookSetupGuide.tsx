'use client';

import { useEffect, useState } from 'react';
import { Check, CheckCircle, Copy, ExternalLink } from 'lucide-react';

const PAGES_QUERY = 'me/accounts?fields=id,name,access_token,tasks';
const ACCOUNT_QUERY = 'me?fields=id,name,token_for_business,assigned_pages,client_business_id,ids_for_pages';

interface Setup {
    available: boolean;
    missing: string[];
    redirectUri: string;
}

function CopyField({ label, value }: { label: string; value: string }) {
    const [copied, setCopied] = useState(false);

    async function copy() {
        try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            // El valor queda visible para copiarlo a mano.
        }
    }

    return (
        <div className="space-y-1">
            <p className="text-xs text-zinc-400">{label}</p>
            <div className="flex items-start gap-2 rounded-xl border border-white/10 bg-black/40 p-3">
                <code className="min-w-0 flex-1 select-all whitespace-pre-wrap break-all text-xs text-white">{value}</code>
                <button type="button" onClick={copy} aria-label={'Copiar ' + label}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-xs font-semibold text-white hover:bg-white/20">
                    {copied ? <Check size={14} /> : <Copy size={14} />}
                    {copied ? 'Copiado' : 'Copiar'}
                </button>
            </div>
        </div>
    );
}

export function FacebookSetupGuide() {
    const [setup, setSetup] = useState<Setup | null>(null);

    useEffect(() => {
        const controller = new AbortController();
        fetch('/api/admin/social/connect/facebook/availability', { signal: controller.signal, cache: 'no-store' })
            .then(response => response.ok ? response.json() : null)
            .then(result => { if (result?.redirectUri) setSetup(result); })
            .catch(() => undefined);
        return () => controller.abort();
    }, []);

    if (!setup) return null;
    const { origin, hostname } = new URL(setup.redirectUri);

    return (
        <section className="space-y-5 rounded-3xl border border-blue-500/20 bg-blue-500/5 p-6 text-sm text-zinc-300">
            <h2 className="text-lg font-bold text-white">
                {setup.available ? 'Facebook está listo para conectar' : 'Activa el botón de Facebook'}
            </h2>
            {setup.available ? (
                <p className="flex gap-2">
                    <CheckCircle size={18} className="shrink-0 text-green-400" />
                    Pulsa «Conectar con Facebook», acepta los permisos y elige tu página.
                </p>
            ) : (
                <p>Se hace una sola vez. Falta en el servidor: <strong className="break-words text-white">{setup.missing.join(', ')}</strong>.</p>
            )}
            <details open={!setup.available}>
                <summary className="cursor-pointer font-semibold text-white">Datos para la app de Meta</summary>
                <ol className="mt-4 list-decimal space-y-5 pl-5 marker:font-bold marker:text-white">
                    <li className="space-y-2">
                        <p>Crea una app con el caso de uso de administrar tu página y añade los permisos <code>pages_show_list</code>, <code>pages_read_engagement</code> y <code>pages_manage_posts</code>.</p>
                        <a href="https://developers.facebook.com/apps/" target="_blank" rel="noreferrer"
                            className="inline-flex items-center gap-2 font-semibold text-blue-300 hover:underline">
                            Abrir Meta for Developers <ExternalLink size={14} />
                        </a>
                    </li>
                    <li className="space-y-2">
                        <p>En la configuración del inicio de sesión con Facebook, pega esta dirección:</p>
                        <CopyField label="URI de redireccionamiento de OAuth válidos" value={setup.redirectUri} />
                    </li>
                    <li className="space-y-2">
                        <p>En la configuración básica de la app, pega estos datos:</p>
                        <CopyField label="Dominios de la app" value={hostname} />
                        <CopyField label="URL de la política de privacidad" value={origin + '/privacidad'} />
                    </li>
                    <li className="space-y-2">
                        <p>Ahí mismo están el identificador y la clave secreta de la app. Ponlos en Dokploy → Environment, guarda y pulsa Deploy:</p>
                        <CopyField label="Variables del servidor" value={'META_CLIENT_ID=\nMETA_CLIENT_SECRET='} />
                        {setup.missing.includes('SOCIAL_CREDENTIALS_KEY') && (
                            <p>Añade también <code className="break-all">SOCIAL_CREDENTIALS_KEY</code>: 64 caracteres hexadecimales que no debes cambiar después.</p>
                        )}
                    </li>
                    <li>
                        Publica la app en Meta. Mientras esté en desarrollo, solo quienes tengan un rol en ella verán lo que publique AJDREW.
                    </li>
                </ol>
            </details>
        </section>
    );
}

/** Ayuda para rellenar a mano el Page ID y el token desde el explorador de la API Graph. */
export function FacebookManualGuide() {
    return (
        <details open className="mb-6 rounded-2xl border border-blue-500/20 bg-blue-500/5 p-4 text-sm text-zinc-300">
            <summary className="cursor-pointer font-semibold text-white">Obtener los datos en la API Graph</summary>
            <ol className="mt-4 list-decimal space-y-4 pl-5 marker:font-bold marker:text-white">
                <li className="space-y-2">
                    <p>Abre el explorador, elige tu app y genera un token con <code>pages_show_list</code>, <code>pages_read_engagement</code> y <code>pages_manage_posts</code>.</p>
                    <a href="https://developers.facebook.com/tools/explorer/" target="_blank" rel="noreferrer"
                        className="inline-flex items-center gap-2 font-semibold text-blue-300 hover:underline">
                        Abrir el explorador <ExternalLink size={14} />
                    </a>
                </li>
                <li className="space-y-2">
                    <p>Pega esta consulta en <strong className="text-white">GET</strong> y envíala:</p>
                    <CopyField label="Consulta de tus páginas y sus tokens" value={PAGES_QUERY} />
                </li>
                <li>
                    De tu página, copia <code>id</code> en Page ID y <code>access_token</code> en Page Access Token. No compartas ese token con nadie.
                </li>
            </ol>
            <div className="mt-4 space-y-2 border-t border-white/10 pt-4">
                <p>¿No aparece tu página? Comprueba qué páginas tiene asignadas tu cuenta:</p>
                <CopyField label="Consulta de tu cuenta" value={ACCOUNT_QUERY} />
            </div>
            <p className="mt-4 text-xs text-zinc-400">Los tokens del explorador vencen pronto. Para una conexión estable, usa «Conectar con Facebook».</p>
        </details>
    );
}
