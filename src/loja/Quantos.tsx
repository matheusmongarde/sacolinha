export function Quantos({ q, max, muda, nome }: { q: number; max: number; muda: (q: number) => void; nome: string }) {
  return <div className="quantos" role="group" aria-label={`Quantidade de ${nome}`}><button type="button" onClick={() => muda(q - 1)} aria-label="Menos um">−</button><output>{q}</output><button type="button" onClick={() => muda(q + 1)} disabled={q >= max} aria-label="Mais um">+</button></div>;
}
