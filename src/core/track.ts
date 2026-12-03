/**
 * Counts what visitors do, for the site's own visit numbers (see the privacy page). The page's
 * analytics gate (scripts/analytics/gate.mjs) defines window.pd and queues events until PostHog
 * loads; without the gate (development, tests) this does nothing. Never pass typed text.
 */
type Props = Record<string, string | number | boolean | null>;

export function track(event: string, props: Props = {}): void {
  try {
    (globalThis as { pd?: (event: string, props: Props) => void }).pd?.(event, props);
  } catch {
    // Counting must never break the trainer.
  }
}
