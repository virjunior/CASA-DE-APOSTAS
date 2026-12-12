"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { markAllReadAction } from "@/server/responsible/actions";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="outline" size="sm" disabled={pending}>
      Marcar todas como lidas
    </Button>
  );
}

/** `<form action>` em vez de onClick: antes da hidratação o formulário é enviado mesmo assim (D29). */
export function MarkAllRead() {
  return (
    <form action={markAllReadAction}>
      <Submit />
    </form>
  );
}
