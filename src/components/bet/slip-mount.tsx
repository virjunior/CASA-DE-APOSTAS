import { connection } from "next/server";
import { getSession } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";
import { getBalanceCents } from "@/server/wallet/wallet";
import { SlipPanel, SlipSheet } from "./slip-dock";

async function viewer() {
  await connection();
  const session = await getSession();
  const balanceCents = session ? await getBalanceCents(prisma, session.user.id) : null;
  return { signedIn: Boolean(session), balanceCents };
}

export async function SlipPanelMount() {
  return <SlipPanel {...await viewer()} />;
}

export async function SlipSheetMount() {
  return <SlipSheet {...await viewer()} />;
}
