"use client";

import { Ticket } from "lucide-react";
import { Dialog } from "radix-ui";
import { useState } from "react";
import { formatOdd } from "@/lib/format";
import { combinedOddMilli } from "@/server/domain/betting/slip";
import { BetSlip } from "./bet-slip";
import { useSlip } from "./slip-store";

type Props = { signedIn: boolean; balanceCents: number | null };

/** Computador largo: coluna fixa à direita. */
export function SlipPanel(props: Props) {
  const slip = useSlip();
  return (
    <section
      aria-labelledby="bilhete-titulo"
      className="sticky top-22 flex max-h-[calc(100dvh-7rem)] flex-col overflow-hidden rounded-md border border-line bg-surface"
    >
      <h2
        id="bilhete-titulo"
        className="flex items-center gap-2 border-b border-line px-4 py-3 font-display text-lg font-semibold uppercase"
      >
        Bilhete
        {slip.length ? (
          <span className="rounded-xs bg-primary px-1.5 tabular text-sm text-primary-foreground">
            {slip.length}
          </span>
        ) : null}
      </h2>
      <BetSlip {...props} />
    </section>
  );
}

/** Celular e tablet: barra flutuante acima das abas, que abre o bilhete numa folha de baixo. */
export function SlipSheet(props: Props) {
  const slip = useSlip();
  const [open, setOpen] = useState(false);
  const odd =
    slip.length >= 2 ? combinedOddMilli(slip.map((s) => s.oddMilli)) : (slip[0]?.oddMilli ?? null);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      {slip.length ? (
        <Dialog.Trigger asChild>
          <button
            type="button"
            className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 flex h-14 items-center justify-between gap-3 rounded-md bg-primary px-4 text-primary-foreground shadow-overlay focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none md:bottom-6 md:left-auto md:w-80 xl:hidden"
          >
            <span className="flex items-center gap-2 font-semibold">
              <Ticket aria-hidden className="size-5" />
              Bilhete · {slip.length} {slip.length === 1 ? "seleção" : "seleções"}
            </span>
            {odd !== null ? (
              <span className="tabular font-mono font-semibold">{formatOdd(odd)}</span>
            ) : null}
          </button>
        </Dialog.Trigger>
      ) : null}
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none" />
        <Dialog.Content
          aria-describedby={undefined}
          // Depois de apostar o bilhete esvazia e o botão que abriu a folha some: o foco vai para o conteúdo.
          onCloseAutoFocus={(e) => {
            if (slip.length) return;
            e.preventDefault();
            document.getElementById("conteudo")?.focus();
          }}
          // Link de dentro (Entrar, Minhas apostas) leva para outra página: a folha fecha junto.
          onClickCapture={(e) => {
            if ((e.target as HTMLElement).closest("a[href]")) setOpen(false);
          }}
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-[88dvh] flex-col rounded-t-xl border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] shadow-overlay data-[state=open]:animate-in data-[state=open]:duration-300 data-[state=open]:slide-in-from-bottom motion-reduce:animate-none md:inset-x-auto md:right-4 md:bottom-4 md:w-96 md:rounded-xl md:border"
        >
          <div
            aria-hidden
            className="mx-auto mt-2 h-1 w-10 rounded-full bg-line-strong md:hidden"
          />
          <div className="flex items-center justify-between px-4 pt-2 pb-1">
            <Dialog.Title className="font-display text-lg font-semibold uppercase">
              Bilhete
            </Dialog.Title>
            <Dialog.Close className="rounded-sm px-2 py-1 text-sm text-fg-muted hover:text-fg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
              Fechar
            </Dialog.Close>
          </div>
          <BetSlip {...props} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
