"use client";

import { useState } from "react";
import { OddButton } from "@/components/bet/odd-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const outcomes = [
  { id: "home", label: "Mandante", start: 2150 },
  { id: "draw", label: "Empate", start: 3300 },
  { id: "away", label: "Visitante", start: 3450 },
] as const;

// Passos fixos para a simulação: o resultado é previsível e igual em todo clique.
const steps = [60, -110, 40, -30, 120, -80];

export function MarketDemo() {
  const [odds, setOdds] = useState<Record<string, { now: number; before?: number }>>(() =>
    Object.fromEntries(outcomes.map((o) => [o.id, { now: o.start }])),
  );
  const [selected, setSelected] = useState<string | null>("home");
  const [suspended, setSuspended] = useState(false);
  const [tick, setTick] = useState(0);

  function simulate() {
    setOdds((prev) =>
      Object.fromEntries(
        outcomes.map((o, i) => {
          const delta = steps[(tick * 3 + i) % steps.length] ?? 0;
          const now = Math.max(1010, prev[o.id]!.now + delta);
          return [o.id, { now, before: prev[o.id]!.now }];
        }),
      ),
    );
    setTick((t) => t + 1);
  }

  return (
    <div className="rounded-lg border border-line bg-surface p-4 shadow-raise">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h4 className="font-semibold">Resultado final</h4>
        <span className="text-sm text-fg-muted">exemplo, sem partida real</span>
      </div>
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Resultado final">
        {outcomes.map((o) => (
          <OddButton
            key={o.id}
            label={o.label}
            oddMilli={odds[o.id]!.now}
            previousOddMilli={odds[o.id]!.before}
            selected={selected === o.id}
            suspended={suspended}
            onToggle={() => setSelected((s) => (s === o.id ? null : o.id))}
          />
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button variant="secondary" size="sm" onClick={simulate} disabled={suspended}>
          Mudar as odds
        </Button>
        <div className="flex items-center gap-2">
          <Switch id="suspender" checked={suspended} onCheckedChange={setSuspended} />
          <Label htmlFor="suspender">Suspender mercado</Label>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {suspended ? "Mercado suspenso" : ""}
      </p>
    </div>
  );
}

export function OddStates() {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
      <OddButton label="Normal" oddMilli={1850} />
      <OddButton label="Escolhida" oddMilli={1850} selected />
      <OddButton label="Subiu" oddMilli={1950} previousOddMilli={1850} />
      <OddButton label="Caiu" oddMilli={1750} previousOddMilli={1850} />
      <OddButton label="Suspensa" oddMilli={1850} suspended />
    </div>
  );
}

export function FormDemo() {
  const [value, setValue] = useState("10,00");
  const cents = Math.round(Number(value.replace(/\./g, "").replace(",", ".")) * 100);
  const invalid = !Number.isFinite(cents) || cents < 100;

  return (
    <div className="grid max-w-sm gap-2">
      <Label htmlFor="valor">Valor da aposta</Label>
      <Input
        id="valor"
        inputMode="decimal"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        aria-invalid={invalid}
        aria-describedby="valor-ajuda"
        className="tabular"
      />
      <p id="valor-ajuda" className={invalid ? "text-sm text-down" : "text-sm text-fg-muted"}>
        {invalid ? "A aposta mínima é de 1,00 crédito." : "Créditos fictícios, sem valor real."}
      </p>
    </div>
  );
}

export function TabsDemo() {
  return (
    <Tabs defaultValue="pre">
      <TabsList>
        <TabsTrigger value="pre">Pré-jogo</TabsTrigger>
        <TabsTrigger value="live">Ao vivo</TabsTrigger>
        <TabsTrigger value="done">Encerrados</TabsTrigger>
      </TabsList>
      <TabsContent value="pre" className="pt-2 text-fg-muted">
        Partidas que ainda não começaram.
      </TabsContent>
      <TabsContent value="live" className="pt-2 text-fg-muted">
        Partidas em andamento, com placar e odds mudando.
      </TabsContent>
      <TabsContent value="done" className="pt-2 text-fg-muted">
        Partidas encerradas e apostas já liquidadas.
      </TabsContent>
    </Tabs>
  );
}

const easings = [
  { name: "snap", value: "var(--ease-snap)", use: "entrada de painel e bilhete" },
  { name: "standard", value: "var(--ease-standard)", use: "troca de estado, hover" },
  { name: "exit", value: "var(--ease-exit)", use: "saída, fechar" },
];

export function MotionDemo() {
  const [on, setOn] = useState(false);

  return (
    <div className="grid gap-4">
      <ul className="grid gap-3">
        {easings.map((e) => (
          <li key={e.name} className="grid gap-1.5 sm:grid-cols-[180px_1fr] sm:items-center">
            <span className="text-sm">
              <span className="tabular font-semibold">ease-{e.name}</span>
              <span className="block text-fg-muted">{e.use}</span>
            </span>
            <span className="relative h-8 rounded-full border border-line bg-surface">
              <span
                className="absolute top-1 size-6 rounded-full bg-acid-ink transition-[left]"
                style={{
                  transitionTimingFunction: e.value,
                  transitionDuration: "var(--duration-slow)",
                  left: on ? "calc(100% - 1.75rem)" : "0.25rem",
                }}
              />
            </span>
          </li>
        ))}
      </ul>
      <div>
        <Button variant="outline" size="sm" onClick={() => setOn((v) => !v)}>
          {on ? "Voltar" : "Reproduzir"}
        </Button>
      </div>
    </div>
  );
}
