import "./TelegramStar.css";

// The Telegram Premium sparkle mark, recolored into the site's violet palette
// and given a gentle idle spin + glow — a lightweight SVG replacement for the
// heavier 3D orb, since a static/animated icon reads better at this size.
export function TelegramStar({ className }: { className?: string }) {
  return (
    <svg
      className={`telegram-star ${className ?? ""}`}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="telegramStarGradient" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#d9b8ff" />
          <stop offset="55%" stopColor="#b56cff" />
          <stop offset="100%" stopColor="#8b3dff" />
        </linearGradient>
      </defs>
      <path
        className="telegram-star-shape"
        fill="url(#telegramStarGradient)"
        d="M24 2C24 14 14 24 2 24C14 24 24 34 24 46C24 34 34 24 46 24C34 24 24 14 24 2Z"
      />
      <path
        className="telegram-star-spark"
        fill="url(#telegramStarGradient)"
        d="M36.5 2C36.5 7 32.5 11 27.5 11C32.5 11 36.5 15 36.5 20C36.5 15 40.5 11 45.5 11C40.5 11 36.5 7 36.5 2Z"
      />
    </svg>
  );
}
