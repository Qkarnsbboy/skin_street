// The Skin Street logo: a green street sign, like the Wall St sign, with a small rifle under "ST".
export default function Logo() {
  return (
    <svg className="logo-sign" viewBox="0 0 420 132" role="img" aria-label="Skin Street">
      <defs>
        <linearGradient id="logo-green" x2="1" y2="1">
          <stop stopColor="#0a8a55" />
          <stop offset="0.55" stopColor="#067a49" />
          <stop offset="1" stopColor="#0b8f59" />
        </linearGradient>
      </defs>
      <rect width="420" height="132" rx="5" fill="url(#logo-green)" />

      {/* textLength keeps the words the same width in any font. */}
      <text x="34" y="110" fontSize="122" textLength="236" lengthAdjust="spacingAndGlyphs">SKIN</text>
      <text x="313" y="56" fontSize="52" textLength="54" lengthAdjust="spacingAndGlyphs">ST</text>

      {/* The rifle. It is our own drawing. */}
      <g transform="translate(288 72) scale(0.69)">
        <path d="M0 18L35 16V25L9 37H0z" />
        <path d="M34 14L80 11l5 3v13H34z" />
        <path d="M42 26h11l-6 19H36z" />
        <path d="M60 26h15c1 10 5 18 12 24l-12 7c-9-8-14-18-15-31z" />
        <path d="M86 15l26 1v9l-26 1z" />
        <rect x="111" y="19" width="34" height="4" />
        <rect x="108" y="13.5" width="20" height="3" />
        <path d="M130 20l2-12h4l1 12z" />
        <rect x="143" y="17.5" width="8" height="7" />
        <path d="M78 12l2-5h6l1 6z" />
      </g>
    </svg>
  );
}
