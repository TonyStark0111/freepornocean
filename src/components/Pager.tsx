import Link from "next/link";

// Prev/Next pager for sources that don't publish a total page count.
export default function Pager({
  page,
  hasNext,
  basePath,
}: {
  page: number;
  hasNext: boolean;
  basePath: string; // e.g. "/gg?sort=latest" or "/search?q=abc&src=gg"
}) {
  if (page <= 1 && !hasNext) return null;
  const sep = basePath.includes("?") ? "&" : "?";
  const href = (p: number) => (p <= 1 ? basePath : `${basePath}${sep}page=${p}`);
  const windowPages: number[] = [];
  for (let p = Math.max(1, page - 2); p <= page; p++) windowPages.push(p);
  return (
    <nav className="pagination" aria-label="Pagination">
      {page > 1 && <Link href={href(page - 1)}>« Prev</Link>}
      {windowPages[0] > 1 && <Link href={href(1)}>1</Link>}
      {windowPages.map((p) =>
        p === page ? (
          <span key={p} className="current">{p}</span>
        ) : (
          <Link key={p} href={href(p)}>{p}</Link>
        ),
      )}
      {hasNext && <Link href={href(page + 1)}>Next »</Link>}
    </nav>
  );
}
