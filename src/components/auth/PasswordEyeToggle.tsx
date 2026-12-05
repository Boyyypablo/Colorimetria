type Props = {
  shown: boolean;
  onClick: () => void;
  label: string;
};

/** Olho que abre (senha visível) e fecha (senha oculta). Sem rótulo de texto. */
export function PasswordEyeToggle({ shown, onClick, label }: Props) {
  return (
    <button
      type="button"
      className="v3-pill-toggle v3-pill-toggle--eye"
      aria-label={label}
      aria-pressed={shown}
      onClick={onClick}
    >
      <svg
        className={shown ? "v3-eye v3-eye--open" : "v3-eye"}
        viewBox="0 0 24 24"
        width="20"
        height="20"
        aria-hidden="true"
      >
        <g className="v3-eye__open">
          <path
            d="M2.6 12S6.2 6.6 12 6.6 21.4 12 21.4 12 17.8 17.4 12 17.4 2.6 12 2.6 12Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="2.35" fill="currentColor" />
        </g>
        <g className="v3-eye__shut">
          <path
            d="M3.2 13.2C5.7 9.4 8.6 7.6 12 7.6s6.3 1.8 8.8 5.6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M7.2 15.4c1.3.9 2.9 1.4 4.8 1.4s3.5-.5 4.8-1.4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </g>
      </svg>
    </button>
  );
}
