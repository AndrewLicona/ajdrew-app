'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { readSession } from '@/shared/services/session';

export default function AuthCallbackPage() {
    const router = useRouter();
    useEffect(() => {
        const controller = new AbortController();
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        void readSession(controller.signal).then(user => {
            if (!controller.signal.aborted) router.replace(user ? '/admin' : '/login?error=google_failed');
        }).catch(() => {
            if (!controller.signal.aborted) router.replace('/login?error=google_failed');
        });
        return () => controller.abort();
    }, [router]);
    return <main className="grid min-h-svh place-items-center bg-[#080e0b] text-white" role="status">Verificando el acceso con Google…</main>;
}
