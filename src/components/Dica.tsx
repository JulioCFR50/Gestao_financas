/** Botãozinho "ⓘ" que abre uma explicação curta. Sem JavaScript: usa <details>. */
export default function Dica({ children, direita = false }: { children: React.ReactNode; direita?: boolean }) {
  return (
    <details className={`dica${direita ? " direita" : ""}`}>
      <summary aria-label="O que é isto?" title="O que é isto?">i</summary>
      <div>{children}</div>
    </details>
  );
}
