import type { Metadata } from "next";
import Link from "next/link";
import { getChannels } from "@/lib/kvs";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Channels" };

export default async function ChannelsPage() {
  const channels = await getChannels();
  return (
    <>
      <h1 className="page-title">Channels</h1>
      <p className="page-sub">Studios &amp; channels from FreePorn.GG (FreshPorno has no channels section).</p>
      {channels.length ? (
        <div className="name-grid">
          {channels.map((c) => (
            <Link key={c.slug} href={`/channel/${c.slug}`} className="name-card">
              <span className="name-card-name">{c.name}</span>
              {c.count ? <span className="name-card-count">{c.count} videos</span> : null}
            </Link>
          ))}
        </div>
      ) : (
        <p className="empty">Channels are unreachable right now.</p>
      )}
    </>
  );
}
