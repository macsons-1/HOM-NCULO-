interface MacSonsFooterProps {
  compact?: boolean;
}

export function AdamJensenTrademarkBadge() {
  return (
    <div
      className="relative inline-flex items-center justify-center w-11 h-11 rounded-lg bg-[#080A10] border border-[#F5D061]/65 shadow-[0_0_18px_rgba(245,208,97,0.22)] shrink-0 select-none"
      aria-label="Logotipo estilo marca registrada de Adam Jensen · MacSons"
      title="MacSons™ · Colectivo Hijos de la Mac"
    >
      <svg
        viewBox="0 0 48 48"
        className="w-9 h-9"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="dxFaceGold" x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="50%" stopColor="#F5D061" />
            <stop offset="100%" stopColor="#B47E14" />
          </linearGradient>
          <linearGradient id="dxLensAmber" x1="12" y1="18" x2="36" y2="23" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F59E0B" />
            <stop offset="50%" stopColor="#FDE047" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
          <linearGradient id="dxSkinTone" x1="24" y1="13" x2="24" y2="35" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#262C3D" />
            <stop offset="100%" stopColor="#141824" />
          </linearGradient>
        </defs>

        {/* Hexagonal cybernetic trademark frame */}
        <polygon
          points="24,2 43,12.8 43,35.2 24,46 5,35.2 5,12.8"
          fill="#0B0E17"
          stroke="url(#dxFaceGold)"
          strokeWidth="1.5"
        />
        {/* Subtle Deus Ex triangle matrix lines */}
        <polygon
          points="24,5.5 39.5,34 8.5,34"
          stroke="#F5D061"
          strokeOpacity="0.22"
          strokeWidth="0.8"
          fill="none"
        />

        {/* High-collar tactical coat */}
        <path
          d="M9.5 41.5 L14.5 30 L19.5 35.5 L24 33 L28.5 35.5 L33.5 30 L38.5 41.5 Z"
          fill="#101420"
          stroke="url(#dxFaceGold)"
          strokeWidth="1.15"
          strokeLinejoin="round"
        />

        {/* Iconic spiky swept-back Adam Jensen hair */}
        <path
          d="M15.2 20.5 L13.8 14.5 L17.2 10 L21.5 7.6 L24 8.6 L27 7.5 L31.2 10.4 L34.2 14.8 L32.8 20.5 L30.2 15.2 L24 13.6 L17.8 15.2 Z"
          fill="#1C2233"
          stroke="#F5D061"
          strokeOpacity="0.7"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />

        {/* Sculpted Adam Jensen face & strong jawline */}
        <path
          d="M16.5 16 L31.5 16 L32 24.5 L28 31.4 L24 33.8 L20 31.4 L16 24.5 Z"
          fill="url(#dxSkinTone)"
          stroke="url(#dxFaceGold)"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />

        {/* Cheekbone & forehead cybernetic augmentation lines */}
        <path d="M18.2 25.2 L20.4 27.6" stroke="#F5D061" strokeOpacity="0.55" strokeWidth="0.85" />
        <path d="M29.8 25.2 L27.6 27.6" stroke="#F5D061" strokeOpacity="0.55" strokeWidth="0.85" />
        <circle cx="15.8" cy="20.4" r="0.9" fill="#38BDF8" />
        <circle cx="32.2" cy="20.4" r="0.9" fill="#38BDF8" />

        {/* Signature angular wraparound amber-gold cybernetic sunglasses */}
        <path
          d="M15 19 L22.8 20.3 L24 21.6 L25.2 20.3 L33 19 L31.6 23 L25.8 23.5 L24 22.1 L22.2 23.5 L16.4 23 Z"
          fill="url(#dxLensAmber)"
          stroke="#FEF08A"
          strokeWidth="0.7"
          strokeLinejoin="round"
        />
        {/* Lens diagonal glint */}
        <line x1="17.5" y1="20" x2="19.6" y2="22.4" stroke="#FFFBEB" strokeOpacity="0.8" strokeWidth="0.9" />
        <line x1="27.2" y1="20.3" x2="29.3" y2="22.6" stroke="#FFFBEB" strokeOpacity="0.8" strokeWidth="0.9" />

        {/* Nose bridge & firm mouth */}
        <line x1="24" y1="22.6" x2="24" y2="26.2" stroke="#F5D061" strokeOpacity="0.65" strokeWidth="0.9" />
        <line x1="21.6" y1="28.1" x2="26.4" y2="28.1" stroke="#E2E8F0" strokeOpacity="0.75" strokeWidth="0.95" />

        {/* Angular trimmed goatee & chin beard */}
        <path
          d="M20.2 29.4 L24 33.4 L27.8 29.4 L25.6 29.4 L24 31.2 L22.4 29.4 Z"
          fill="url(#dxFaceGold)"
        />
      </svg>
      <span
        className="absolute -top-1.5 -right-1.5 px-1 py-[1px] rounded bg-[#F5D061] text-[#05060A] font-mono text-[8px] font-extrabold leading-none tracking-tight shadow"
        aria-hidden="true"
      >
        TM
      </span>
    </div>
  );
}

export function MacSonsFooter({ compact = false }: MacSonsFooterProps) {
  if (compact) {
    return (
      <div className="pt-3 border-t border-white/15">
        <div className="rounded-xl bg-[#0B0E17] border border-[#F5D061]/35 px-3.5 py-2.5 flex items-center justify-start gap-3.5 text-left">
          <AdamJensenTrademarkBadge />
          <div className="flex flex-col gap-0.5 min-w-0">
            <p className="text-xs sm:text-[13px] text-[#F8FAFC] font-medium leading-snug">
              Colectivo Hijos de la Mac · <strong className="text-[#F5D061]">MacSons</strong>
              <sup className="text-[10px] text-[#F5D061] ml-0.5 font-bold">™</sup>
            </p>
            <p className="text-xs text-[#CBD5E1] leading-snug">
              Este proyecto es gracias a este colectivo · Síguenos en{' '}
              <a
                href="https://youtube.com/@macsons.1"
                target="_blank"
                rel="noreferrer"
                className="text-[#7DD3FC] hover:text-[#BAE6FD] underline underline-offset-2 font-semibold"
              >
                YouTube macsons.1
              </a>
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <footer className="w-full bg-[#07090F] border-t border-[#F5D061]/35 py-2.5 px-3 sm:px-5 mb-16 md:mb-0">
      <div className="w-full flex items-center justify-start gap-3.5 text-left">
        <AdamJensenTrademarkBadge />
        <div className="flex flex-col gap-0.5 min-w-0">
          <p className="text-xs sm:text-[13px] text-[#F8FAFC] font-medium leading-snug">
            Este proyecto es gracias al colectivo Hijos de la Mac ·{' '}
            <strong className="text-[#F5D061]">MacSons</strong>
            <sup className="text-[10px] text-[#F5D061] ml-0.5 font-bold">™</sup>
          </p>
          <p className="text-xs text-[#CBD5E1] leading-snug">
            Para más información síguenos en{' '}
            <a
              href="https://youtube.com/@macsons.1"
              target="_blank"
              rel="noreferrer"
              className="text-[#7DD3FC] hover:text-[#BAE6FD] underline underline-offset-2 font-semibold"
            >
              YouTube macsons.1
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
