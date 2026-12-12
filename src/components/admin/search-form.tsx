import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Busca por GET: o filtro fica na URL e funciona sem JavaScript. */
export function SearchForm({
  action,
  q,
  label,
  hidden,
}: {
  action: string;
  q: string;
  label: string;
  hidden?: Record<string, string>;
}) {
  const id = `busca-${action.replace(/\W/g, "")}`;
  return (
    <form action={action} role="search" className="flex flex-wrap items-end gap-2">
      {Object.entries(hidden ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <div className="flex flex-col gap-1">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        <Input id={id} name="q" defaultValue={q} className="w-72 max-w-full" />
      </div>
      <Button type="submit" variant="outline">
        Buscar
      </Button>
    </form>
  );
}
