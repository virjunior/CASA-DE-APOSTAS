"use client";

import { useLiveEvent } from "./live-store";

/** "· suspenso" ao lado do título do mercado, acompanhando o SSE quando o evento está ao vivo. */
export function LiveMarketNote({
  eventId,
  marketId,
  suspended,
  live,
}: {
  eventId: string;
  marketId: string;
  suspended: boolean;
  live: boolean;
}) {
  const m = useLiveEvent(live ? eventId : null)?.markets[marketId];
  const off = m ? !m.open : suspended;
  return off ? <span className="text-sm font-normal text-fg-muted">· suspenso</span> : null;
}
