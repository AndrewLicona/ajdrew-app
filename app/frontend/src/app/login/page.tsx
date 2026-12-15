'use client';

import { Suspense, useState, type FormEvent } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { FcGoogle } from 'react-icons/fc';

function LoginForm() {
    const router = useRouter();
    const params = useSearchParams();
    const [visible, setVisible] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const googleError = params.get('error');
    const message = error || (googleError === 'google_access'
        ? 'Esta cuenta de Google necesita acceso al panel. Usa el correo autorizado por AJDREW.'
        : googleError ? 'Google no completó el acceso. Inténtalo de nuevo.' : '');

    async function handleLogin(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        setLoading(true);
        setError('');
        try {
            const response = await fetch('/api/auth/session', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: String(data.get('email')).trim(), password: data.get('password') }),
            });
            if (response.ok) {
                localStorage.removeItem('token');
                localStorage.removeItem('user');
                const redirect = params.get('redirect');
                router.replace(redirect && /^\/admin(?:\/[\w/-]*)?$/.test(redirect) ? redirect : '/admin');
                return;
            }
            setError(response.status === 401 ? 'Revisa tu correo y contraseña.'
                : response.status === 429 ? 'Demasiados intentos. Espera un momento y vuelve a probar.'
                    : 'El acceso no está disponible en este momento.');
        } catch {
            setError('No pudimos conectar con el servidor. Inténtalo de nuevo.');
        }
        setLoading(false);
    }

    return (
        <form onSubmit={handleLogin} data-testid="login-form" className="space-y-4">
            <div>
                <label htmlFor="email" className="mb-2 block text-sm text-zinc-200">Correo autorizado</label>
                <input id="email" name="email" type="email" autoComplete="username" required data-testid="email-input"
                    className="w-full rounded-xl border border-white/20 bg-black/40 px-4 py-3 text-white focus:outline-2 focus:outline-emerald-300" />
            </div>
            <div>
                <label htmlFor="password" className="mb-2 block text-sm text-zinc-200">Contraseña</label>
                <div className="relative">
                    <input id="password" name="password" type={visible ? 'text' : 'password'} autoComplete="current-password" required
                        data-testid="password-input" className="w-full rounded-xl border border-white/20 bg-black/40 py-3 pl-4 pr-12 text-white focus:outline-2 focus:outline-emerald-300" />
                    <button type="button" aria-pressed={visible} aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                        data-testid="password-toggle" onClick={() => setVisible(!visible)}
                        className="absolute inset-y-0 right-0 grid w-12 place-items-center text-zinc-300 hover:text-white">
                        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                </div>
            </div>
            {message && <p role="alert" className="rounded-lg border border-red-400/25 bg-red-400/10 px-3 py-2 text-sm text-red-200">{message}</p>}
            <button type="submit" disabled={loading} data-testid="login-submit-button"
                className="flex w-full items-center justify-center gap-3 rounded-xl bg-emerald-300 px-4 py-3 font-bold text-emerald-950 enabled:hover:bg-emerald-200 disabled:opacity-60">
                {loading ? 'Verificando…' : 'Entrar al panel'} <ArrowRight size={18} />
            </button>
            <div className="flex items-center gap-3 py-1 text-sm text-zinc-400 before:h-px before:flex-1 before:bg-white/15 after:h-px after:flex-1 after:bg-white/15">o</div>
            <a href="/api/auth/google" data-testid="google-login-button"
                className="flex w-full items-center justify-center gap-3 rounded-xl border border-white/20 px-4 py-3 font-semibold text-white hover:bg-white/10">
                <FcGoogle size={20} /> Continuar con Google
            </a>
        </form>
    );
}

export default function LoginPage() {
    return (
        <main className="grid min-h-svh bg-[#080e0b] text-white lg:grid-cols-[1fr_minmax(400px,0.8fr)]">
            <div className="relative overflow-hidden border-b border-emerald-300/15 bg-[radial-gradient(ellipse_at_bottom_left,#174a36,transparent_65%)] px-6 py-7 lg:flex lg:flex-col lg:justify-between lg:border-b-0 lg:border-r lg:px-14 lg:py-12">
                <Link href="/" className="relative inline-flex items-center gap-2 text-sm font-semibold text-emerald-100 hover:text-white">
                    <ArrowLeft size={16} /> Volver a AJDREW
                </Link>
                <div className="relative mt-6 flex items-center gap-4 lg:my-auto lg:flex-col lg:items-start lg:gap-6">
                    <Image src="/LOGO-AJDREW.png" alt="" width={144} height={144} priority className="size-14 object-contain lg:size-36" />
                    <p className="text-4xl font-black italic leading-none tracking-tight text-emerald-100 lg:text-8xl">AJDREW</p>
                </div>
            </div>
            <div className="mx-auto flex w-full max-w-lg flex-col justify-center px-6 py-9 sm:px-12 lg:py-16">
                <h1 className="mb-6 text-3xl font-black leading-tight sm:text-4xl">Acceso al panel</h1>
                <Suspense fallback={<p className="text-zinc-300">Cargando acceso…</p>}><LoginForm /></Suspense>
                <Link href="/privacidad" className="mt-8 self-start text-sm text-zinc-400 underline-offset-4 hover:underline">Privacidad</Link>
            </div>
        </main>
    );
}
