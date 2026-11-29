import React, { useEffect, useState } from 'react';

interface SplashScreenProps {
  visible: boolean;
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ visible, onFinish }) => {
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    if (!visible) {
      setFadingOut(false);
      return;
    }

    const fadeTimer = window.setTimeout(() => {
      setFadingOut(true);
    }, 2200);

    const finishTimer = window.setTimeout(() => {
      onFinish();
    }, 2650);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(finishTimer);
    };
  }, [visible, onFinish]);

  if (!visible) return null;

  const handleDismiss = () => {
    setFadingOut(true);
    window.setTimeout(onFinish, 250);
  };

  return (
    <div
      onClick={handleDismiss}
      role="dialog"
      aria-label="Tela de abertura Saborô."
      className={`fixed inset-0 z-[70] flex items-center justify-center overflow-hidden select-none cursor-pointer transition-opacity duration-450 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        background:
          'radial-gradient(circle at 50% 45%, #E31A22 0%, #D3171E 54%, #9B0D12 100%)',
      }}
    >
      {/* Container proporcional 9:19 para ícones de fundo nos cantos */}
      <div className="relative w-full h-full max-w-[460px] max-h-[970px] flex flex-col items-center justify-between py-14 px-6">
        {/* =====================================================
            ÍCONES DE COMIDA EM TRAÇO FINO NOS CANTOS (CREME #FFF6E3, BAIXA OPACIDADE)
        ====================================================== */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {/* Topo Esquerda: Pizza */}
          <svg
            viewBox="0 0 80 80"
            fill="none"
            className="absolute top-10 left-5 w-20 h-20 text-[#FFF6E3] opacity-[0.13] -rotate-12"
          >
            <path
              d="M16 24C30 14 50 14 64 24L40 68L16 24Z"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M20 31C32 23 48 23 60 31"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <circle cx="36" cy="39" r="3.5" stroke="currentColor" strokeWidth="1.9" />
            <circle cx="46" cy="43" r="3" stroke="currentColor" strokeWidth="1.9" />
            <circle cx="39" cy="52" r="2.8" stroke="currentColor" strokeWidth="1.9" />
          </svg>

          {/* Topo Direita: Copo de Refrigerante */}
          <svg
            viewBox="0 0 80 80"
            fill="none"
            className="absolute top-12 right-5 w-20 h-20 text-[#FFF6E3] opacity-[0.13] rotate-12"
          >
            <path
              d="M44 26L52 10L60 12"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <rect
              x="22"
              y="26"
              width="36"
              height="6"
              rx="3"
              stroke="currentColor"
              strokeWidth="2.2"
            />
            <path
              d="M25 32H55L50 66H30L25 32Z"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M27.5 45H52.5"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>

          {/* Meio Esquerda Superior: Garfo e Colher */}
          <svg
            viewBox="0 0 80 80"
            fill="none"
            className="absolute top-[25%] -left-2 w-16 h-16 text-[#FFF6E3] opacity-[0.10] rotate-12"
          >
            <path
              d="M28 14V30M33 14V30M38 14V30M28 28C28 33 30.5 36 33 36V66"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <ellipse
              cx="52"
              cy="24"
              rx="6"
              ry="9.5"
              stroke="currentColor"
              strokeWidth="2.2"
            />
            <path
              d="M52 34V66"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>

          {/* Meio Direita Inferior: Pizza menor */}
          <svg
            viewBox="0 0 80 80"
            fill="none"
            className="absolute bottom-[25%] -right-2 w-16 h-16 text-[#FFF6E3] opacity-[0.10] -rotate-[22deg]"
          >
            <path
              d="M18 26C31 17 49 17 62 26L40 66L18 26Z"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="37" cy="40" r="3" stroke="currentColor" strokeWidth="1.8" />
            <circle cx="44" cy="48" r="2.8" stroke="currentColor" strokeWidth="1.8" />
          </svg>

          {/* Rodapé Esquerda: Hambúrguer */}
          <svg
            viewBox="0 0 88 80"
            fill="none"
            className="absolute bottom-14 left-4 w-22 h-20 text-[#FFF6E3] opacity-[0.13] -rotate-6"
          >
            <path
              d="M16 36C16 21 28 15 44 15C60 15 72 21 72 36H16Z"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M13 43C18 39 24 44 30 40C36 44 42 39 48 43C54 39 60 44 66 40C70 42 73 41 75 43"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <rect
              x="16"
              y="48"
              width="56"
              height="8"
              rx="4"
              stroke="currentColor"
              strokeWidth="2.2"
            />
            <path
              d="M18 59H70V63C70 67 66 70 62 70H26C22 70 18 67 18 63V59Z"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          {/* Rodapé Direita: Garfo e Colher */}
          <svg
            viewBox="0 0 80 80"
            fill="none"
            className="absolute bottom-12 right-5 w-20 h-20 text-[#FFF6E3] opacity-[0.13] rotate-[16deg]"
          >
            <path
              d="M26 14V30M31 14V30M36 14V30M26 28C26 33 28.5 36 31 36V66"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <ellipse
              cx="51"
              cy="24"
              rx="6.5"
              ry="10"
              stroke="currentColor"
              strokeWidth="2.2"
            />
            <path
              d="M51 34V66"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* Espaçador superior */}
        <div className="h-6" />

        {/* =====================================================
            BLOCO CENTRAL: "Saborô." + VAPOR + SORRISO + SLOGAN
        ====================================================== */}
        <div className="relative z-10 flex flex-col items-center text-center">
          <div
            className="relative inline-flex items-baseline leading-none tracking-tight"
            style={{ fontFamily: "'Nunito', 'Plus Jakarta Sans', sans-serif" }}
          >
            <span className="text-[56px] sm:text-[64px] font-black text-[#FFF6E3]">
              Sabor
            </span>

            {/* Letra "o" com duas fumaças curvas amarelas substituindo o acento circunflexo */}
            <span className="relative inline-block text-[56px] sm:text-[64px] font-black text-[#FFF6E3]">
              <svg
                viewBox="0 0 42 36"
                fill="none"
                aria-hidden="true"
                className="absolute -top-6 left-1/2 -translate-x-1/2 w-9 h-8 pointer-events-none"
              >
                <path
                  d="M15 31C11 24 19 19 14 11C12 7 14 4 16 3"
                  stroke="#FFB52E"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  className="splash-steam-1"
                />
                <path
                  d="M27 31C23 24 31 19 26 11C24 7 26 4 28 3"
                  stroke="#FFB52E"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  className="splash-steam-2"
                />
              </svg>
              o
            </span>

            {/* Ponto final em amarelo-mostarda */}
            <span className="text-[56px] sm:text-[64px] font-black text-[#FFB52E]">
              .
            </span>
          </div>

          {/* Sorriso amarelo grosso e curvo com pontas arredondadas */}
          <svg
            viewBox="0 0 180 28"
            fill="none"
            aria-hidden="true"
            className="w-44 sm:w-48 h-7 mt-1"
          >
            <path
              d="M12 7C58 25 122 25 168 7"
              stroke="#FFB52E"
              strokeWidth="8.5"
              strokeLinecap="round"
            />
          </svg>

          {/* Slogan */}
          <p className="mt-4 text-[17px] sm:text-[19px] font-semibold text-[#FFF6E3] tracking-tight">
            Sabor que vai até você
          </p>
        </div>

        {/* =====================================================
            PARTE INFERIOR: TRÊS BOLINHAS AMARELAS DE LOADING
        ====================================================== */}
        <div className="relative z-10 flex items-center justify-center gap-2.5 pb-4">
          <span className="w-3 h-3 rounded-full bg-[#FFB52E] splash-dot splash-dot-1" />
          <span className="w-3 h-3 rounded-full bg-[#FFB52E] splash-dot splash-dot-2" />
          <span className="w-3 h-3 rounded-full bg-[#FFB52E] splash-dot splash-dot-3" />
        </div>
      </div>
    </div>
  );
};
