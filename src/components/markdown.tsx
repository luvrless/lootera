import Link from "@/components/link";
/** Small safe subset: builds React nodes, never HTML strings, and only links inside this site. */
function inline(s: string): React.ReactNode[] { return s.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g).map((p, i) => { if (/^\*\*.+\*\*$/.test(p)) return <strong key={i}>{p.slice(2, -2)}</strong>; if (/^`.+`$/.test(p)) return <code key={i}>{p.slice(1, -1)}</code>; const m = p.match(/^\[([^\]]+)\]\(([^)]+)\)$/); if (m) return /^\/(?![/\\])/.test(m[2]) ? <Link key={i} className="link" href={m[2]}>{m[1]}</Link> : m[1]; return p; }); }
export function Markdown({ text }: { text: string }) {
  const out: React.ReactNode[] = [], L = text.split("\n"); let i = 0; const cells = (l: string) => l.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
  while (i < L.length) {
    const l = L[i]; if (!l.trim()) { i++; continue; }
    if (l.startsWith("```")) { const b: string[] = []; i++; while (i < L.length && !L[i].startsWith("```")) b.push(L[i++]); i++; out.push(<pre key={i}>{b.join("\n")}</pre>); continue; }
    if (/^\|/.test(l) && /^\|?[\s:|-]+\|?$/.test(L[i + 1] ?? "")) { const h = cells(l), r: string[][] = []; i += 2; while (i < L.length && /^\|/.test(L[i])) r.push(cells(L[i++])); out.push(<div key={i} className="overflow-x-auto"><table><thead><tr>{h.map((c, k) => <th key={k}>{inline(c)}</th>)}</tr></thead><tbody>{r.map((x, k) => <tr key={k}>{x.map((c, n) => <td key={n}>{inline(c)}</td>)}</tr>)}</tbody></table></div>); continue; }
    const re = /^\s*[-*]\s+/.test(l) ? /^\s*[-*]\s+/ : /^\s*\d+[.)]\s+/.test(l) ? /^\s*\d+[.)]\s+/ : null;
    if (re) { const b: string[] = []; while (i < L.length && re.test(L[i])) b.push(L[i++].replace(re, "")); const T = re.source.includes("d+") ? "ol" : "ul"; out.push(<T key={i}>{b.map((x, k) => <li key={k}>{inline(x)}</li>)}</T>); continue; }
    if (/^#{1,6}\s/.test(l)) { out.push(<p key={i}><strong>{inline(l.replace(/^#+\s/, ""))}</strong></p>); i++; continue; }
    const b = [l]; i++; while (i < L.length && L[i].trim() && !/^(\s*[-*]\s|\s*\d+[.)]\s|#|\||```)/.test(L[i])) b.push(L[i++]); out.push(<p key={i}>{inline(b.join(" "))}</p>);
  }
  return <div className="prose-lt [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 text-ink!">{out}</div>;
}
