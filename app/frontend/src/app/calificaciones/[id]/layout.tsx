import { Metadata } from 'next';

type Props = {
    params: Promise<{ id: string }>
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { id } = await params;
    try {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || process.env.INTERNAL_API_URL || 'http://localhost:3000/api';
        const res = await fetch(`${apiUrl}/tablas-calificacion`);
        if (res.ok) {
            const data: { id: string; slug: string; nombre: string; image?: string | null }[] = await res.json();
            const category = data.find((table) => table.id === id || table.slug === id);
            if (category) {
                let ogImages: string[] = [];
                if (category.image) {
                    if (category.image.startsWith('[')) {
                        try {
                            const parsed = JSON.parse(category.image);
                            ogImages = parsed.map((u: string) => u.startsWith('http') || u.startsWith('/') || u.startsWith('data:') ? u : `data:image/png;base64,${u}`);
                        } catch {}
                    } else {
                        ogImages = [category.image.startsWith('http') || category.image.startsWith('/') || category.image.startsWith('data:') ? category.image : `data:image/png;base64,${category.image}`];
                    }
                }

                return {
                    title: `Ranking: ${category.nombre} | AJDREW`,
                    description: `Descubre el Top 5 Oficial de ${category.nombre} y mira quiénes dominan la lista.`,
                    openGraph: {
                        title: `Ranking Oficial - ${category.nombre}`,
                        description: `Mira la lista completa y los puntajes más altos en este ranking.`,
                        type: 'website',
                        images: ogImages,
                    }
                };
            }
        }
    } catch (e) {
        console.error('Error generating metadata for ranking', e);
    }
    
    return {
        title: 'Ranking Oficial | AJDREW',
        description: 'Descubre los mejores ítems calificados por la comunidad.',
    };
}

export default function Layout({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}
