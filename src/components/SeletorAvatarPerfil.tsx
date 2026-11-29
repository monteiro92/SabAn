import React, { useEffect, useRef, useState } from 'react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Check, Pencil, X } from 'lucide-react';
import { db } from '../firebase';

export const AVATARES_SABORO = [
  { id: 'chef-laranja', nome: 'Chef Saborô', bg: 'from-[#EA580C] to-[#C2410C]', emoji: '👨‍🍳' },
  { id: 'burger-lover', nome: 'Rei do Burger', bg: 'from-[#F59E0B] to-[#B45309]', emoji: '🍔' },
  { id: 'pizza-fan', nome: 'Mestre Pizza', bg: 'from-[#DC2626] to-[#991B1B]', emoji: '🍕' },
  { id: 'motoboy-turbo', nome: 'Entrega Turbo', bg: 'from-[#16A34A] to-[#15803D]', emoji: '🛵' },
  { id: 'cliente-vip', nome: 'Cliente VIP', bg: 'from-[#7C3AED] to-[#5B21B6]', emoji: '👑' },
  { id: 'acai-energy', nome: 'Açaí Power', bg: 'from-[#9333EA] to-[#6B21A8]', emoji: '🍧' },
  { id: 'sorriso-sabor', nome: 'Fome Zero', bg: 'from-[#0284C7] to-[#0369A1]', emoji: '😎' },
  { id: 'churras-brasa', nome: 'Na Brasa', bg: 'from-[#1F2937] to-[#111827]', emoji: '🔥' },
] as const;

export type AvatarSaboroId = (typeof AVATARES_SABORO)[number]['id'];
type AvatarSize = 'sm' | 'md' | 'lg';

type AvatarBadgeProps = {
  avatarId?: string | null;
  size?: AvatarSize;
};

export function AvatarBadge({ avatarId = 'chef-laranja', size = 'md' }: AvatarBadgeProps) {
  const avatar = AVATARES_SABORO.find((item) => item.id === avatarId) || AVATARES_SABORO[0];
  const tamanhos: Record<AvatarSize, string> = {
    sm: 'w-9 h-9 text-base',
    md: 'w-12 h-12 text-xl',
    lg: 'w-16 h-16 text-3xl',
  };

  return (
    <div
      role="img"
      aria-label={`Avatar ${avatar.nome}`}
      className={`${tamanhos[size]} rounded-full bg-gradient-to-br ${avatar.bg} border-2 border-[var(--saboro-surface)] shadow-sm flex items-center justify-center shrink-0 select-none`}
    >
      <span className="leading-none" aria-hidden="true">{avatar.emoji}</span>
    </div>
  );
}

type SeletorAvatarPerfilProps = {
  userId?: string | null;
  avatarAtual?: string;
  onSalvar?: (avatarId: AvatarSaboroId) => void;
  onErro?: (mensagem: string) => void;
};

export function SeletorAvatarPerfil({
  userId,
  avatarAtual = 'chef-laranja',
  onSalvar,
  onErro,
}: SeletorAvatarPerfilProps) {
  const [selecionado, setSelecionado] = useState<string>(avatarAtual);
  const [salvando, setSalvando] = useState(false);
  const [aberto, setAberto] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const primeiroAvatarRef = useRef<HTMLButtonElement>(null);
  const estavaAbertoRef = useRef(false);

  useEffect(() => {
    setSelecionado(avatarAtual);
  }, [avatarAtual]);

  useEffect(() => {
    if (!userId) return;
    let ativo = true;
    getDoc(doc(db, 'users', userId))
      .then((snapshot) => {
        const salvo = snapshot.exists() ? snapshot.data().avatarId : null;
        if (ativo && typeof salvo === 'string' && AVATARES_SABORO.some((item) => item.id === salvo)) {
          setSelecionado(salvo);
          onSalvar?.(salvo as AvatarSaboroId);
        }
      })
      .catch((error) => {
        console.error('Erro ao carregar avatar:', error);
      });
    return () => { ativo = false; };
  }, [userId]);

  useEffect(() => {
    if (aberto) {
      primeiroAvatarRef.current?.focus();
      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          setAberto(false);
          return;
        }
        if (event.key !== 'Tab' || !sheetRef.current) return;
        const focusable = Array.from(
          sheetRef.current.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      };
      document.addEventListener('keydown', handleKeyDown);
      estavaAbertoRef.current = true;
      return () => document.removeEventListener('keydown', handleKeyDown);
    }
    if (estavaAbertoRef.current) {
      estavaAbertoRef.current = false;
      triggerRef.current?.focus();
    }
  }, [aberto]);

  const handleEscolher = async (avatarId: AvatarSaboroId) => {
    if (salvando) return;
    if (selecionado === avatarId) {
      setAberto(false);
      return;
    }
    const anterior = selecionado;
    setSelecionado(avatarId);

    if (!userId) {
      onSalvar?.(avatarId);
      setAberto(false);
      return;
    }

    setSalvando(true);
    try {
      await setDoc(
        doc(db, 'users', userId),
        { uid: userId, avatarId, updatedAt: serverTimestamp() },
        { merge: true }
      );
      onSalvar?.(avatarId);
      setAberto(false);
    } catch (error) {
      setSelecionado(anterior);
      console.error('Erro ao salvar avatar:', error);
      onErro?.('Não foi possível salvar seu avatar. Verifique sua conexão e tente novamente.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setAberto(true)}
        aria-label="Alterar avatar"
        aria-haspopup="dialog"
        aria-expanded={aberto}
        className="relative min-h-[64px] min-w-[64px] rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--saboro-red)]"
      >
        <AvatarBadge avatarId={customerAvatarIdSafe(selecionado)} size="lg" />
        <span className="absolute -bottom-0.5 -right-0.5 grid h-6 w-6 place-items-center rounded-full border-2 border-[var(--saboro-surface)] bg-[var(--saboro-red)] text-white">
          <Pencil className="h-3 w-3" aria-hidden="true" />
        </span>
      </button>

      {aberto && (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center bg-black/55 px-0 md:items-center md:px-4"
          onClick={() => setAberto(false)}
          aria-hidden={false}
        >
          <div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="avatar-sheet-title"
            onClick={(event) => event.stopPropagation()}
            className="sheet-slide-up w-full max-w-[480px] rounded-t-3xl border border-[var(--saboro-border)] bg-[var(--saboro-surface)] px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] pt-4 text-[var(--saboro-text)] shadow-2xl md:rounded-3xl"
          >
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[var(--saboro-border)] md:hidden" />
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 id="avatar-sheet-title" className="text-base font-extrabold">Escolha seu avatar</h2>
                <p className="mt-0.5 text-xs text-[var(--saboro-muted)]">Toque em um avatar para aplicar.</p>
              </div>
              <button
                type="button"
                onClick={() => setAberto(false)}
                aria-label="Fechar seleção de avatar"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--saboro-surface-alt)] focus-visible:outline-2 focus-visible:outline-[var(--saboro-red)]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-x-2 gap-y-4">
              {AVATARES_SABORO.map((item, index) => {
                const ativo = selecionado === item.id;
                return (
                  <button
                    key={item.id}
                    ref={index === 0 ? primeiroAvatarRef : undefined}
                    type="button"
                    onClick={() => void handleEscolher(item.id)}
                    disabled={salvando}
                    aria-pressed={ativo}
                    aria-label={`Selecionar avatar ${item.nome}`}
                    className="flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-xl px-1 py-2 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--saboro-red)] disabled:opacity-60"
                  >
                    <span className="relative">
                      <span className={`flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br ${item.bg} text-2xl shadow-sm ${ativo ? 'ring-[3px] ring-[var(--saboro-red)] ring-offset-2 ring-offset-[var(--saboro-surface)]' : 'opacity-85'}`}>
                        {item.emoji}
                      </span>
                      {ativo && (
                        <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[var(--saboro-surface)] bg-[var(--saboro-green)] text-white">
                          <Check className="h-3 w-3" aria-hidden="true" />
                        </span>
                      )}
                    </span>
                    <span className={`text-center text-[10px] leading-tight ${ativo ? 'font-extrabold text-[var(--saboro-red)]' : 'font-medium text-[var(--saboro-muted)]'}`}>
                      {item.nome}
                    </span>
                  </button>
                );
              })}
            </div>
            {salvando && <p role="status" className="mt-3 text-center text-xs font-bold text-[var(--saboro-muted)]">Salvando avatar…</p>}
            {!userId && (
              <p className="mt-3 text-center text-[11px] text-[var(--saboro-muted)]">
                Conecte sua conta Google para sincronizar o avatar entre dispositivos.
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function customerAvatarIdSafe(value: string): string {
  return AVATARES_SABORO.some((item) => item.id === value) ? value : 'chef-laranja';
}
