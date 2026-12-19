import Image from 'next/image';
import styles from './login-workshop.module.css';

/** O palco: uma luz roxa atrás do gato e outra, mais fraca, atrás da folha de vidro. */
export function WorkshopBackdrop() {
  return <div className={styles.backdrop} aria-hidden="true"></div>;
}

export function LoginWorkshop() {
  return (
    <div className={styles.workshop} aria-hidden="true">
      <div className={styles.scene}>
        <Image
          src="/auth-workshop.webp"
          alt=""
          width={1024}
          height={1024}
          priority
          sizes="(min-width: 1024px) 60vw, 100vw"
        />
        <svg viewBox="0 0 100 100" className={styles.effects}>
          <circle className={styles.tray} cx="51" cy="39" r="9" fill="#e9ff68" />
          <g className={styles.order}>
            <rect width="4.5" height="6" rx=".4" fill="#ff69aa" />
            <path d="M.8 1.4h2.9m-2.9 1h2.9m-2.9 1h2m-2 1h2.9" stroke="#4b1743" strokeWidth=".28" />
          </g>
          <g className={styles.receipt}>
            <path d="M0 0q2 1 5 0l-1 7q-3 1-5 0Z" fill="#fa62aa" />
            <path d="M.5 1.5h3m-3.2 1h2m-2.3 1h3m-3.3 1h2" stroke="#4b1743" strokeWidth=".3" />
          </g>
          <g className={styles.beltLights} stroke="#ecff66" strokeWidth=".6" strokeLinecap="round">
            <path d="M65 72l2-1m.4 1.2 2-1m.4 1.2 2-1" />
          </g>
        </svg>
      </div>
    </div>
  );
}

export function LoginDelivery({ delivered }: { delivered: boolean }) {
  return (
    <div className={styles.loading} data-delivered={delivered}>
      <WorkshopBackdrop />
      <svg viewBox="0 0 460 200" className={styles.delivery} aria-hidden="true">
        <defs>
          <linearGradient id="delivery-violet" x2="0" y2="1">
            <stop stopColor="#b47cff" />
            <stop offset=".48" stopColor="#6e30e0" />
            <stop offset="1" stopColor="#35116e" />
          </linearGradient>
          <linearGradient id="delivery-kraft" x2="0" y2="1">
            <stop stopColor="#efab58" />
            <stop offset="1" stopColor="#be6f35" />
          </linearGradient>
        </defs>
        <path
          className={styles.trail}
          d="M144 128Q226 18 320 117"
          fill="none"
          stroke="#deff47"
          strokeWidth="3"
          strokeDasharray="5 8"
          strokeLinecap="round"
        />
        <g className={styles.conveyor}>
          <path
            d="M26 149v-36a25 25 0 0 1 25-25h27v13H51a12 12 0 0 0-12 12v36Z"
            fill="url(#delivery-violet)"
          />
          <rect x="17" y="141" width="145" height="32" rx="16" fill="url(#delivery-violet)" />
          <path d="M32 146h113" stroke="#c7a3ff" strokeWidth="2" opacity=".7" />
          <g fill="#ad7aff" stroke="#3b176e" strokeWidth="4">
            <circle cx="42" cy="157" r="7" />
            <circle cx="89" cy="157" r="7" />
            <circle cx="136" cy="157" r="7" />
          </g>
          <path d="m18 151-7 13h24l8-13Z" fill="#dbfc42" />
        </g>
        <g className={styles.counter}>
          <rect x="322" y="109" width="108" height="56" rx="4" fill="url(#delivery-violet)" />
          <path d="M336 115h77v39h-77z" fill="#ffca71" />
          <path d="M313 110l14-27h93l18 27Z" fill="#f64b9d" />
          <path
            d="m327 110 10-27h13l-8 27Zm28 0 6-27h13l-2 27Zm29 0-1-27h13l6 27Z"
            fill="#ffe8e2"
          />
          <rect x="314" y="151" width="123" height="15" rx="4" fill="#a374fb" />
        </g>
        <g className={styles.parcel}>
          <path d="M0 9 13 0h43L43 9Z" fill="#ffd28d" />
          <path d="M43 9 56 0v34L43 44Z" fill="#9d542e" />
          <path d="M0 9h43v35H0z" fill="url(#delivery-kraft)" />
          <path d="M17 9 30 0h9L26 9v12h-9z" fill="#8f43e7" />
          <path d="M7 26h25v12H7z" fill="#fff0d9" />
          <path d="M11 29v6m4-6v6m4-6v6m4-6v6m5-6v6" stroke="#2f2338" strokeWidth="1.8" />
        </g>
        <g className={styles.handoff}>
          <path d="M379 127q-12 0-21 12l5 10h26v-18z" fill="#a553f1" />
          <path
            d="M363 137q-5-10-11-7l-8 4q-3 3 0 6-3 6 3 8l10 2q6 0 9-4z"
            fill="#fff2ed"
            stroke="#221331"
            strokeWidth="2"
          />
          <path d="m344 140 8 1m-6 4 7 1" fill="none" stroke="#ab8cae" strokeWidth="1.4" />
          <circle cx="315" cy="66" r="17" fill="#271a38" stroke="#deff47" strokeWidth="3" />
          <path
            d="m307 65 6 6 10-11"
            fill="none"
            stroke="#deff47"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </svg>
      <p role="status">{delivered ? 'Tudo pronto' : 'Entrando.'}</p>
    </div>
  );
}
