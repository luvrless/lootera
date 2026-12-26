import { OrderView } from "@/components/order-view";
import { requireUser } from "@/server/session";
export const metadata = { title: "Order" };
export default async function Page({ params }: { params: Promise<{ number: string }> }) { const { number } = await params; return <OrderView number={number} user={await requireUser(`/account/orders/${number}`)} side="buyer" />; }
