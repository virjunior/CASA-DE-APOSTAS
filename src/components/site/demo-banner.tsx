/** Aviso fixo em toda página: é demo, e nada aqui vale dinheiro. */
export function DemoBanner() {
  return (
    <div
      role="note"
      aria-label="Aviso de demonstração"
      className="bg-primary px-4 py-1.5 text-center text-sm font-medium text-primary-foreground"
    >
      Demo de portfólio. Só créditos fictícios: nada aqui é dinheiro de verdade, nem vira prêmio.
    </div>
  );
}
