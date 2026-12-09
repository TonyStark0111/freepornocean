import type { Metadata } from "next";
import SourceBrowse from "@/components/SourceBrowse";
import { SOURCES } from "@/lib/kvs";

export const dynamic = "force-dynamic";
export const runtime = "edge";
export const metadata: Metadata = { title: `${SOURCES.xhamster.name} Videos` };

export default function XhamsterPage({ searchParams }: { searchParams: { sort?: string; page?: string } }) {
  return <SourceBrowse source="xhamster" searchParams={searchParams} />;
}
