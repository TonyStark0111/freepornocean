import type { Metadata } from "next";
import SourceBrowse from "@/components/SourceBrowse";
import { SOURCES } from "@/lib/kvs";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: `${SOURCES.porndos.name} Videos` };

export default function PorndosPage({ searchParams }: { searchParams: { sort?: string; page?: string } }) {
  return <SourceBrowse source="porndos" searchParams={searchParams} />;
}
