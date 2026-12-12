"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { markAllReadAction } from "@/server/responsible/actions";

export function MarkAllRead() {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={() => startTransition(async () => void (await markAllReadAction()))}
    >
      Marcar todas como lidas
    </Button>
  );
}
