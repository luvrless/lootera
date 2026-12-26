"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "@/lib/go";
import type { Result } from "@/components/form";
import { UserError } from "@/server/db";
import * as P from "@/server/passkeys";
import { actor, clientInfo, deviceId, deviceLabel, startSession } from "@/server/session";
import { raw, run, safeNext, str, uuid } from "./run";
// The browser that asked must be the one that answers, so the request is also kept in a cookie scripts cannot read.
const ASKED = "ltpk", opts = { httpOnly: true, sameSite: "strict" as const, secure: process.env.NODE_ENV === "production", path: "/" };
const keep = async (challenge: string) => { (await cookies()).set(ASKED, challenge, { ...opts, maxAge: 300 }); };
const take = async () => { const jar = await cookies(), c = jar.get(ASKED)?.value; jar.set(ASKED, "", { ...opts, maxAge: 0 }); if (!c) throw new UserError("That took too long. Try again."); return c; };
export const loginOptions = async (): Promise<Result> => run(async () => { const options = await P.passkeyLoginOptions((await clientInfo()).ip); await keep(options.challenge); return { data: { options } }; });
export const loginWithPasskey = async (answer: unknown, next: string): Promise<Result> => run(async () => {
  const c = await clientInfo(), id = await P.passkeyLogin(await take(), answer, { ...c, device: await deviceId(), label: deviceLabel(c.ua) });
  await startSession(id); redirect(safeNext(String(next)));
});
export const startAdd = async (_: Result, f: FormData) => run(async () => { const options = await P.startPasskey(await actor(), raw(f, "password")); await keep(options.challenge); return { data: { options } }; });
export const finishAdd = async (answer: unknown, name: string): Promise<Result> => run(async () => { const u = await actor(); await P.addPasskey(u, await take(), answer, String(name), deviceLabel((await clientInfo()).ua)); revalidatePath("/account/security"); });
export const remove = async (_: Result, f: FormData) => run(async () => { await P.removePasskey(await actor(), uuid(f, "id"), raw(f, "password")); revalidatePath("/account/security"); return "Passkey removed."; });
