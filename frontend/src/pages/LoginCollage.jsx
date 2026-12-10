import React from 'react'

function Hand({ x, y, rotate = 0, skin, sleeve, cuff }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`} filter="url(#collage-shadow)">
      {/* forearm / sleeve */}
      <rect x="-11" y="2" width="22" height="64" rx="10" fill={sleeve} />
      <rect x="-11" y="2" width="22" height="12" rx="6" fill={cuff} opacity="0.85" />
      {/* palm */}
      <rect x="-15" y="-30" width="30" height="42" rx="12" fill={skin} />
      {/* fingers */}
      <rect x="-13" y="-54" width="7" height="30" rx="3.5" fill={skin} />
      <rect x="-5" y="-58" width="7" height="34" rx="3.5" fill={skin} />
      <rect x="3" y="-54" width="7" height="30" rx="3.5" fill={skin} />
      {/* thumb */}
      <rect
        x="10"
        y="-30"
        width="7"
        height="24"
        rx="3.5"
        fill={skin}
        transform="rotate(-40 13.5 -18)"
      />
    </g>
  )
}

export function LoginCollage() {
  return (
    <svg
      viewBox="0 0 360 440"
      preserveAspectRatio="xMidYMax slice"
      className="h-full w-full"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <filter id="collage-shadow" x="-40%" y="-40%" width="180%" height="180%">
          <feDropShadow dx="0" dy="5" stdDeviation="5" floodColor="#4A3018" floodOpacity="0.22" />
        </filter>
        <filter id="collage-soft" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#4A3018" floodOpacity="0.18" />
        </filter>
        <filter id="collage-torn" x="-20%" y="-20%" width="140%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="3" seed="8" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="5" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <linearGradient id="collage-screen" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#143642" />
          <stop offset="1" stopColor="#0C2530" />
        </linearGradient>
        <linearGradient id="collage-pill" x1="0" y1="0" x2="1" y2="0">
          <stop stopColor="#F4B860" />
          <stop offset="1" stopColor="#E39A3B" />
        </linearGradient>
      </defs>

      {/* Wall */}
      <rect width="360" height="440" fill="#D9BC93" />
      <circle cx="180" cy="200" r="150" fill="#E5CCAA" opacity="0.35" />

      {/* Torn chart paper (top left) */}
      <g transform="rotate(-8 90 100)" filter="url(#collage-soft)">
        <rect x="18" y="42" width="132" height="104" rx="3" fill="#FBF6EA" filter="url(#collage-torn)" />
        <rect x="32" y="56" width="48" height="5" rx="2.5" fill="#C7B79E" />
        <rect x="32" y="68" width="30" height="4" rx="2" fill="#DCCFBB" />
        <polyline
          points="34,120 52,104 70,112 88,84 106,94 122,74 132,80"
          fill="none"
          stroke="#2A9D8F"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="88" cy="84" r="3.5" fill="#E76F51" />
        <line x1="32" y1="132" x2="136" y2="132" stroke="#E2D7C5" strokeWidth="1.5" />
      </g>

      {/* Torn network paper (top right) */}
      <g transform="rotate(7 268 92)" filter="url(#collage-soft)">
        <rect x="210" y="40" width="122" height="94" rx="3" fill="#FBF6EA" filter="url(#collage-torn)" />
        <path
          d="M228 96L254 76L280 90L306 62"
          stroke="#D6C8B2"
          strokeWidth="1.6"
          fill="none"
          strokeDasharray="3 4"
        />
        <circle cx="228" cy="96" r="5" fill="#2A9D8F" />
        <circle cx="254" cy="76" r="4" fill="#E76F51" />
        <circle cx="280" cy="90" r="4.5" fill="#E8C468" />
        <circle cx="306" cy="62" r="5" fill="#2A9D8F" />
        <rect x="228" y="54" width="40" height="4" rx="2" fill="#C7B79E" />
      </g>

      {/* Floating capsule */}
      <g transform="rotate(-28 44 176)" filter="url(#collage-shadow)">
        <rect x="30" y="172" width="30" height="12" rx="6" fill="#F7F2E8" />
        <rect x="30" y="172" width="15" height="12" rx="6" fill="#E76F51" />
      </g>

      {/* Hands (wrists tucked behind the laptop) */}
      <Hand x={116} y={270} rotate={-16} skin="#F3C9A2" sleeve="#9B8AC4" cuff="#B6A7D9" />
      <Hand x={182} y={274} rotate={2} skin="#D9A066" sleeve="#2A9D8F" cuff="#4FB3A6" />
      <Hand x={248} y={270} rotate={18} skin="#A9714B" sleeve="#D9A441" cuff="#E8BC66" />

      {/* Medicine box held by left hand */}
      <g transform="translate(86 148) rotate(-6)" filter="url(#collage-shadow)">
        <path d="M0 10L14 0L56 0L42 10Z" fill="#EAF6F2" />
        <path d="M42 10L56 0L56 40L42 50Z" fill="#BFE3DA" />
        <rect x="0" y="10" width="42" height="40" fill="#F7FCFA" />
        <rect x="15" y="20" width="12" height="20" rx="2" fill="#2A9D8F" />
        <rect x="11" y="24" width="20" height="12" rx="2" fill="#2A9D8F" />
        <rect x="4" y="43" width="18" height="3" rx="1.5" fill="#C9DED8" />
      </g>

      {/* Pill bottle held by centre hand */}
      <g transform="translate(170 148) rotate(6)" filter="url(#collage-shadow)">
        <rect x="0" y="8" width="28" height="44" rx="6" fill="url(#collage-pill)" />
        <rect x="2" y="0" width="24" height="12" rx="3" fill="#FBF6EA" />
        <rect x="0" y="22" width="28" height="16" fill="#FBF6EA" opacity="0.92" />
        <rect x="5" y="27" width="18" height="3" rx="1.5" fill="#C7B79E" />
        <rect x="5" y="32" width="12" height="3" rx="1.5" fill="#D9CCB8" />
      </g>

      {/* Parcel held by right hand */}
      <g transform="translate(244 158) rotate(-8)" filter="url(#collage-shadow)">
        <rect x="0" y="8" width="48" height="36" rx="2" fill="#C89A6A" />
        <rect x="0" y="8" width="48" height="9" fill="#B8875A" />
        <rect x="19" y="8" width="10" height="36" fill="#2A9D8F" opacity="0.9" />
        <rect x="19" y="8" width="10" height="9" fill="#2A9D8F" />
        <path d="M20 26H28M24 22V30" stroke="#FBF6EA" strokeWidth="2" strokeLinecap="round" />
      </g>

      {/* Floor / table top */}
      <path d="M0 356C58 344 104 364 172 356C240 348 300 366 360 352V440H0V356Z" fill="#B8A5D7" />
      <path
        d="M0 356C58 344 104 364 172 356C240 348 300 366 360 352"
        stroke="#F4EFE4"
        strokeWidth="3"
        fill="none"
        opacity="0.55"
      />

      {/* Laptop shadow */}
      <ellipse cx="180" cy="352" rx="98" ry="12" fill="#6B567F" opacity="0.32" />

      {/* Laptop */}
      <g filter="url(#collage-soft)">
        <rect x="112" y="250" width="136" height="96" rx="7" fill="#14313B" />
        <rect x="118" y="256" width="124" height="84" rx="3" fill="url(#collage-screen)" />
        {/* mini dashboard */}
        <rect x="124" y="262" width="112" height="8" rx="2" fill="#1F4A55" />
        <circle cx="128" cy="266" r="1.6" fill="#7FC8BE" />
        <rect x="134" y="265" width="24" height="2.5" rx="1.25" fill="#5E8891" />
        <rect x="124" y="276" width="33" height="24" rx="3" fill="#1D4550" />
        <rect x="161" y="276" width="33" height="24" rx="3" fill="#1D4550" />
        <rect x="198" y="276" width="38" height="24" rx="3" fill="#1D4550" />
        <circle cx="135" cy="288" r="7" fill="none" stroke="#2A9D8F" strokeWidth="2.5" />
        <rect x="147" y="282" width="6" height="12" rx="1" fill="#7FC8BE" />
        <rect x="169" y="282" width="18" height="3" rx="1.5" fill="#7FC8BE" />
        <rect x="169" y="289" width="11" height="2.5" rx="1.25" fill="#4E7880" />
        <rect x="205" y="282" width="24" height="3" rx="1.5" fill="#E8C468" />
        <rect x="205" y="289" width="16" height="2.5" rx="1.25" fill="#4E7880" />
        <rect x="124" y="306" width="112" height="28" rx="3" fill="#1A3D47" />
        <polyline
          points="130,328 143,319 156,324 169,313 182,318 195,309 208,314 221,305 230,309"
          fill="none"
          stroke="#7FC8BE"
          strokeWidth="2"
          strokeLinecap="round"
        />
        {/* deck */}
        <path d="M98 346H262L252 366H108L98 346Z" fill="#A9DCD3" />
        <path d="M98 346H262L261 350H99L98 346Z" fill="#C7EAE4" />
        <rect x="146" y="353" width="68" height="4" rx="2" fill="#8CC9BF" />
      </g>

      {/* Small clinicians */}
      <g filter="url(#collage-shadow)">
        <ellipse cx="298" cy="404" rx="11" ry="3" fill="#6B567F" opacity="0.3" />
        <circle cx="298" cy="364" r="5" fill="#8C5A3C" />
        <path d="M293 371H303L305 396H291L293 371Z" fill="#F7F2E8" />
        <path d="M294 396H298V408H294V396Z" fill="#2A9D8F" />
        <path d="M299 396H303V408H299V396Z" fill="#2A9D8F" />
        <path d="M304 376L312 382" stroke="#F7F2E8" strokeWidth="4" strokeLinecap="round" />
      </g>
      <g filter="url(#collage-shadow)">
        <ellipse cx="326" cy="404" rx="11" ry="3" fill="#6B567F" opacity="0.3" />
        <circle cx="326" cy="366" r="5" fill="#5F3A24" />
        <path d="M321 373H331L333 398H319L321 373Z" fill="#E8C468" />
        <path d="M322 398H326V410H322V398Z" fill="#3F3A56" />
        <path d="M327 398H331V410H327V398Z" fill="#3F3A56" />
      </g>

      {/* Stethoscope */}
      <g filter="url(#collage-shadow)">
        <path
          d="M28 378C36 360 54 358 68 368C84 380 94 378 104 366"
          fill="none"
          stroke="#2A9D8F"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path d="M104 366C114 354 128 356 132 368" fill="none" stroke="#2A9D8F" strokeWidth="4" strokeLinecap="round" />
        <circle cx="134" cy="372" r="8" fill="#2A9D8F" />
        <circle cx="134" cy="372" r="4" fill="#F7F2E8" />
      </g>

      {/* Capsules and pencil */}
      <g transform="rotate(-32 160 392)" filter="url(#collage-shadow)">
        <rect x="146" y="388" width="30" height="12" rx="6" fill="#F7F2E8" />
        <rect x="146" y="388" width="15" height="12" rx="6" fill="#E76F51" />
      </g>
      <g transform="rotate(22 246 400)" filter="url(#collage-shadow)">
        <rect x="220" y="396" width="52" height="9" rx="2" fill="#E8C468" />
        <path d="M220 396L210 400.5L220 405V396Z" fill="#C9A15C" />
        <rect x="266" y="396" width="6" height="9" rx="1.5" fill="#E76F51" />
      </g>

      {/* Paper scraps */}
      <path d="M56 414L72 410L78 418L62 422Z" fill="#F7F2E8" opacity="0.8" />
      <path d="M178 424L190 421L194 428L182 431Z" fill="#F7F2E8" opacity="0.7" />
      <circle cx="336" cy="330" r="3" fill="#F7F2E8" opacity="0.8" />
      <circle cx="40" cy="316" r="2.5" fill="#F7F2E8" opacity="0.7" />
    </svg>
  )
}
