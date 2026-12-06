/** Aparece na hora ao trocar de tela, enquanto o servidor monta a página. */
export default function PainelLoading() {
  return (
    <main className="desk-main" aria-busy="true">
      <div className="shell desk-loading" role="status">
        <span className="sr-only">Carregando…</span>
        <div className="desk-loading__bar desk-loading__bar--eyebrow" />
        <div className="desk-loading__bar desk-loading__bar--title" />
        <div className="desk-loading__grid">
          <div className="desk-loading__card" />
          <div className="desk-loading__card" />
          <div className="desk-loading__card" />
        </div>
        <div className="desk-loading__panel" />
      </div>
    </main>
  );
}
