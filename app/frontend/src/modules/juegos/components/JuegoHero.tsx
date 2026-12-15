import React from 'react';
import Image from 'next/image';
import { catalogImage } from '@/shared/utils/catalogImage';
import { Juego } from '../types/juego';
import { isFootballGame } from '../football-games';

interface JuegoHeroProps {
    juego: Juego;
}

export const JuegoHero: React.FC<JuegoHeroProps> = ({ juego }) => {
    const appIcon = isFootballGame(juego.slug);
    return (
        <div className="relative flex min-h-[55svh] w-full flex-col items-center justify-end overflow-hidden px-4 pb-10 pt-20 sm:min-h-[62svh]">
            <Image
                src={juego.image ? catalogImage(juego.image, 1280) : '/LOGO-AJDREW.png'}
                alt=""
                fill
                className="object-cover opacity-10 blur-md"
                priority
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#060906] via-[#060906]/75 to-transparent"></div>

            <div className="relative z-10 mt-10 flex flex-col items-center gap-6">
                <div className={`relative size-40 overflow-hidden border-2 border-white/15 bg-black/40 shadow-2xl md:size-52 ${appIcon ? 'rounded-3xl' : 'rounded-full'}`}>
                    <div className="relative size-full">
                        <Image
                            src={juego.image ? catalogImage(juego.image, 416) : '/LOGO-AJDREW.png'}
                            alt={juego.nombre}
                            fill
                            className={appIcon ? 'object-contain' : 'object-cover'}
                            sizes="(max-width: 768px) 160px, 208px"
                        />
                    </div>
                </div>

                <div className="text-center space-y-4 max-w-2xl px-4">
                    <h1 className="text-5xl md:text-7xl font-black text-white italic uppercase tracking-tighter drop-shadow-2xl">
                        {juego.nombre}
                    </h1>
                    <p className="mx-auto max-w-xl text-sm font-medium leading-relaxed text-zinc-200 md:text-base">
                        {juego.descripcion}
                    </p>
                </div>
            </div>
        </div>
    );
};
