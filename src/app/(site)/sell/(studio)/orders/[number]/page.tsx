import { OrderView } from "@/components/order-view";
import { requireSeller } from "@/server/session";
export const metadata = { title: "Sale" };
export default async function Page({ params }: { params: Promise<{ number: string }> }) { return <OrderView number={(await params).number} user={await requireSeller()} side="seller" />; }
