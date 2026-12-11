import { IconInfo } from './icons.jsx';
import { roundBtn } from './cls.js';

/**
 * Kop: merknaam en info-knop. Het weer staat niet meer in de kop (walkthrough #16): het komt van je thuisplaats
 * en de temperatuur staat in Omstandigheden, de wind bij het resultaat.
 */
export default function Topbar({ onInfo }) {
  return (
    <header className="flex justify-between items-center pt-5 px-5 short:pt-2.5 wide:pt-7 wide:px-12 low:pt-4">
      <span className="font-mono text-[14px] font-bold tracking-[0.22em]">RANGY</span>
      <button type="button" className={roundBtn} onClick={onInfo} aria-label="Uitleg">
        <IconInfo />
      </button>
    </header>
  );
}
