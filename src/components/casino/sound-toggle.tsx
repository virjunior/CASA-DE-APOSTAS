"use client";

import { Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { setMuted, useMuted } from "@/lib/sound";

/** Liga e desliga os efeitos sonoros de todos os jogos. */
export function SoundToggle() {
  const muted = useMuted();
  return (
    <Button
      variant="outline"
      size="sm"
      aria-pressed={!muted}
      onClick={() => setMuted(!muted)}
      className="self-start"
      data-testid="sound-toggle"
    >
      {muted ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}
      Som
    </Button>
  );
}
