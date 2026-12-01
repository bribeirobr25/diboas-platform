import { DisclaimerNote } from '@/components/UI/DisclaimerNote';

interface HostRegulatoryDisclaimerProps {
  text: string;
  className?: string;
}

/**
 * The regulatory disclaimer rendered on `/market`, beside the product disclaimer: one text,
 * translated into each locale, addressing EU (MiCA), US, UK and Brazil (CVM) readers together. Lives in `components/Legal/` with the
 * other legal texts. (Its earlier header described a separate analytics product's
 * disclaimer beside it; no such product is planned, C2-S G1.)
 */
export function HostRegulatoryDisclaimer({ text, className }: HostRegulatoryDisclaimerProps) {
  return (
    <DisclaimerNote variant="projection" className={className}>
      {text}
    </DisclaimerNote>
  );
}
