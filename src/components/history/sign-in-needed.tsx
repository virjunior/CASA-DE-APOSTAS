import Link from "next/link";
import { EmptyState } from "@/components/catalog/empty-state";
import { Button } from "@/components/ui/button";

export function SignInNeeded({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <EmptyState
      title={title}
      action={
        <Button asChild>
          <Link href="/entrar">Entrar</Link>
        </Button>
      }
    >
      {children}
    </EmptyState>
  );
}
