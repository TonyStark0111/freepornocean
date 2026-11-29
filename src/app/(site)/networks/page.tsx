import type { Metadata } from "next";
import Link from "next/link";
import { getNetworks } from "@/lib/kvs";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Networks" };

export default async function NetworksPage() {
  const networks = await getNetworks();
  return (
    <>
      <h1 className="page-title">Networks</h1>
      <p className="page-sub">Premium networks from FreePorn.GG (FreshPorno has no networks section).</p>
      {networks.length ? (
        <div className="name-grid">
          {networks.map((n) => (
            <Link key={n.slug} href={`/network/${n.slug}`} className="name-card">
              <span className="name-card-name">{n.name}</span>
            </Link>
          ))}
        </div>
      ) : (
        <p className="empty">Networks are unreachable right now.</p>
      )}
    </>
  );
}
