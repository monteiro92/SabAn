import React, { useEffect, useRef, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';

type BannerDestaque = {
  id: string;
  lojaId: string;
  lojaNome: string;
  cidade: string;
  bannerUrl: string;
  descontoTexto: string;
  icone: string;
  ativo?: boolean;
  expiraEm?: string;
};

type Props = {
  cidadeFiltro?: string;
  onSelecionarLoja?: (lojaId: string) => void;
};

const BANNERS_FALLBACK: BannerDestaque[] = [
  {
    id: 'default-1',
    lojaId: 'brasa-e-pao',
    lojaNome: 'Brasa & Pão',
    cidade: 'Balsas',
    descontoTexto: '60%',
    icone: '🔥',
    bannerUrl: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 'default-2',
    lojaId: 'pizzaria-top-sabor',
    lojaNome: 'Pizzaria Top Sabor',
    cidade: 'Balsas',
    descontoTexto: '30%',
    icone: '🍕',
    bannerUrl: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 'default-3',
    lojaId: 'saboro-destaque',
    lojaNome: 'Saborô',
    cidade: 'Riachão',
    descontoTexto: '50%',
    icone: '🔥',
    bannerUrl: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=800&q=80',
  },
];

function normalizarCidade(valor?: string) {
  return (valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(' - ')[0].trim().toLowerCase();
}

export function BannerCarrossel3({ cidadeFiltro, onSelecionarLoja }: Props) {
  const [banners, setBanners] = useState<BannerDestaque[]>(BANNERS_FALLBACK);
  const [indiceAtivo, setIndiceAtivo] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      query(collection(db, 'destaques_ativos'), where('ativo', '==', true)),
      (snapshot) => {
        const agora = Date.now();
        let lista = snapshot.docs
          .map((item) => ({ id: item.id, ...item.data() } as BannerDestaque))
          .filter((item) => {
            const expiracao = Date.parse(item.expiraEm || '');
            return Boolean(item.lojaId && item.bannerUrl && Number.isFinite(expiracao) && expiracao > agora);
          })
          .sort((a, b) => Date.parse(a.expiraEm || '') - Date.parse(b.expiraEm || ''));

        if (cidadeFiltro) {
          const daCidade = lista.filter((item) => normalizarCidade(item.cidade) === normalizarCidade(cidadeFiltro));
          if (daCidade.length > 0) lista = daCidade;
        }

        const ids = new Set(lista.map((item) => item.id));
        const fallback = BANNERS_FALLBACK.filter((item) => !ids.has(item.id));
        setBanners([...lista, ...fallback].slice(0, 3));
        setIndiceAtivo(0);
        if (scrollRef.current) scrollRef.current.scrollTo({ left: 0, behavior: 'auto' });
      },
      (error) => {
        console.error('Erro ao carregar banners em destaque:', error);
        setBanners(BANNERS_FALLBACK);
      }
    );
    return () => unsubscribe();
  }, [cidadeFiltro]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setIndiceAtivo((atual) => {
        const proximo = (atual + 1) % banners.length;
        const trilho = scrollRef.current;
        if (trilho) {
          trilho.scrollTo({
            left: proximo * (trilho.clientWidth * 0.84 + 12),
            behavior: 'smooth',
          });
        }
        return proximo;
      });
    }, 4000);
    return () => window.clearInterval(timer);
  }, [banners.length]);

  const handleScroll = () => {
    const trilho = scrollRef.current;
    if (!trilho) return;
    const larguraSlide = trilho.clientWidth * 0.84 + 12;
    const index = Math.max(0, Math.min(banners.length - 1, Math.round(trilho.scrollLeft / larguraSlide)));
    setIndiceAtivo(index);
  };

  const irParaSlide = (index: number) => {
    setIndiceAtivo(index);
    const trilho = scrollRef.current;
    if (!trilho) return;
    trilho.scrollTo({
      left: index * (trilho.clientWidth * 0.84 + 12),
      behavior: 'smooth',
    });
  };

  return (
    <section className="space-y-2.5" aria-label="Restaurantes em destaque">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-base font-extrabold text-gray-900">Restaurantes em destaque</h2>
        <span className="text-[11px] font-bold text-gray-400">{indiceAtivo + 1} / 3</span>
      </div>

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="scrollbar-none flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-2"
      >
        {banners.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelecionarLoja?.(item.lojaId)}
            aria-label={`Abrir ${item.lojaNome}`}
            className="group relative h-[142px] w-[84%] shrink-0 snap-center overflow-hidden rounded-2xl bg-[#14110F] text-center shadow-md transition active:scale-[0.98] sm:w-[260px]"
          >
            <img src={item.bannerUrl} alt={item.lojaNome} loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-55 transition duration-500 group-hover:scale-105" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/60" />
            <div className="absolute right-0 top-0 rounded-bl-2xl bg-[#DC2626] px-3 py-1.5 leading-none text-white shadow-sm">
              <span className="block text-base font-black">{item.descontoTexto || '50%'}</span>
              <span className="mt-0.5 block text-[10px] font-bold uppercase">OFF</span>
            </div>
            <div className="relative z-10 flex h-full flex-col items-center justify-center px-4 pt-2">
              <span className="mb-1 text-xl leading-none drop-shadow">{item.icone || '🔥'}</span>
              <h3 className="line-clamp-1 text-lg font-extrabold leading-tight text-amber-400 drop-shadow">{item.lojaNome}</h3>
              <span className="mt-0.5 text-xs font-semibold text-gray-200 drop-shadow">{item.cidade || 'Balsas'}</span>
            </div>
          </button>
        ))}
      </div>

      <div className="flex items-center justify-center gap-1.5 pt-0.5">
        {banners.map((item, index) => (
          <button
            key={item.id}
            type="button"
            aria-label={`Ir para banner ${index + 1}`}
            aria-current={indiceAtivo === index ? 'true' : undefined}
            onClick={() => irParaSlide(index)}
            className={`h-1.5 rounded-full transition-all duration-300 ${indiceAtivo === index ? 'w-6 bg-[#EA580C]' : 'w-1.5 bg-gray-300'}`}
          />
        ))}
      </div>
    </section>
  );
}
