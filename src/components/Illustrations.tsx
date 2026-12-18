export function SidebarBrandLogo({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
      <rect x="2" y="2" width="40" height="40" rx="11" fill="#0B2E2B" />
      <path
        d="M8 12h4.5l3.2 14.5a2 2 0 0 0 2 1.5h13.5a2 2 0 0 0 1.95-1.56L35.5 16H14.5"
        stroke="#10E88A"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="17" y="18" width="4.5" height="6" rx="1" fill="#10E88A" />
      <rect x="23.5" y="18" width="4.5" height="6" rx="1" fill="#10E88A" />
      <circle cx="19" cy="33.5" r="2.6" fill="#10E88A" />
      <circle cx="30" cy="33.5" r="2.6" fill="#10E88A" />
    </svg>
  );
}

export function StorefrontIcon({ className = 'w-12 h-12' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <rect x="10" y="28" width="44" height="28" rx="4" fill="#FFD166" />
      <rect x="14" y="34" width="14" height="14" rx="2" fill="#70D6FF" />
      <rect x="36" y="34" width="14" height="22" rx="2" fill="#2A5C99" />
      <circle cx="47" cy="46" r="1.5" fill="#FFD166" />
      <path d="M6 28L12 12H52L58 28H6Z" fill="#FF6B4A" />
      <path d="M16 12L14 28H24L25 12H16Z" fill="#FFFFFF" />
      <path d="M35 12L36 28H46L44 12H35Z" fill="#FFFFFF" />
      <rect x="6" y="26" width="52" height="5" rx="2.5" fill="#E84C30" />
      <rect x="6" y="54" width="52" height="4" rx="2" fill="#10B981" />
    </svg>
  );
}

export function InventoryBoxIcon({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
      <path d="M28 8L48 18V39L28 49L8 39V18L28 8Z" fill="#E6B17A" />
      <path d="M28 8L48 18L28 28L8 18L28 8Z" fill="#F4C998" />
      <path d="M28 28V49L48 39V18L28 28Z" fill="#CF935A" />
      <path d="M19 13L38 23" stroke="#FFF4E6" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function GroceryBasketArtwork({ className = 'w-full max-w-[270px]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 300 220" fill="none" className={className} aria-hidden="true">
      {/* Fresh greens */}
      <ellipse cx="92" cy="82" rx="34" ry="28" fill="#32B743" />
      <ellipse cx="74" cy="92" rx="22" ry="20" fill="#4AD95A" />
      <ellipse cx="118" cy="70" rx="24" ry="26" fill="#239B33" />
      {/* Milk bottle */}
      <rect x="196" y="34" width="30" height="66" rx="10" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="2" />
      <rect x="202" y="24" width="18" height="12" rx="3" fill="#2563EB" />
      <rect x="200" y="56" width="22" height="18" rx="3" fill="#DBEAFE" />
      {/* Baguette */}
      <g transform="rotate(26 238 80)">
        <rect x="218" y="36" width="30" height="84" rx="15" fill="#F59E0B" />
        <path d="M226 54L240 60M226 70L240 76M226 86L240 92" stroke="#D97706" strokeWidth="3" strokeLinecap="round" />
      </g>
      {/* Tomatoes & Bell peppers */}
      <circle cx="116" cy="98" r="20" fill="#EF4444" />
      <circle cx="110" cy="91" r="6" fill="#FCA5A5" opacity="0.6" />
      <circle cx="152" cy="92" r="21" fill="#F97316" />
      <circle cx="145" cy="84" r="6" fill="#FED7AA" opacity="0.6" />
      <ellipse cx="176" cy="102" rx="18" ry="16" fill="#16A34A" />
      {/* Basket handle */}
      <path d="M128 112L172 68" stroke="#1E293B" strokeWidth="9" strokeLinecap="round" />
      {/* Yellow Basket */}
      <path d="M56 108H244L228 176C226 182 220 186 214 186H86C80 186 74 182 72 176L56 108Z" fill="#FACC15" />
      <rect x="48" y="102" width="204" height="14" rx="7" fill="#FDE047" />
      {/* Basket slats */}
      <rect x="84" y="126" width="12" height="42" rx="6" fill="#EAB308" />
      <rect x="112" y="126" width="12" height="42" rx="6" fill="#EAB308" />
      <rect x="140" y="126" width="12" height="42" rx="6" fill="#EAB308" />
      <rect x="168" y="126" width="12" height="42" rx="6" fill="#EAB308" />
      <rect x="196" y="126" width="12" height="42" rx="6" fill="#EAB308" />
      {/* Purple Slogan Ribbon */}
      <path
        d="M28 164C98 152 202 152 272 164L262 206C198 194 102 194 38 206L28 164Z"
        fill="url(#ribbonGrad)"
      />
      {/* Sparkles */}
      <path d="M276 168L288 163M278 178L292 179M274 188L284 195" stroke="#5B3CF5" strokeWidth="3" strokeLinecap="round" />
      <text
        x="150"
        y="178"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="13.5"
        fontWeight="700"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        Smart Management
      </text>
      <text
        x="150"
        y="194"
        textAnchor="middle"
        fill="#EDE9FE"
        fontSize="13"
        fontWeight="700"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        Better Business!
      </text>
      <defs>
        <linearGradient id="ribbonGrad" x1="28" y1="164" x2="272" y2="206" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6C4CF7" />
          <stop offset="1" stopColor="#5135DF" />
        </linearGradient>
      </defs>
    </svg>
  );
}
