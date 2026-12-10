import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, LoaderCircle, ShieldCheck } from "lucide-react";
import { supabase } from "./lib/supabase";

type BobinaResult = {
  authorized: true;
  customer_name: string;
  bobina_number: string | number;
  expires_at: string;
  label: Record<string, string | number>;
};

const fields: Array<[string, string]> = [
  ["customer", "Cliente"],
  ["paperType", "Tipo de papel"],
  ["lot", "Lote (Nº BOB MP3)"],
  ["date", "Data"],
  ["shift", "Turno"],
  ["bobNumber", "Nº da bobina"],
  ["measure", "Medida"],
  ["weight", "Peso"],
];

export default function BobinaLookup() {
  const [result, setResult] = useState<BobinaResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    const currentUrl = new URL(window.location.href);
    const fragmentParams = new URLSearchParams(currentUrl.hash.replace(/^#/, ""));
    const token = fragmentParams.get("token")?.trim()
      ?? currentUrl.searchParams.get("token")?.trim()
      ?? "";

    async function lookup() {
      if (!token) {
        if (active) {
          setMessage("Este link não contém uma autorização de consulta. Solicite um novo link ao responsável da Trópicos.");
          setLoading(false);
        }
        return;
      }

      const { data, error } = await supabase.functions.invoke("bobina-access", {
        body: { action: "lookup", token },
      });

      if (!active) return;
      // Remove the credential from the visible address/history after validation.
      currentUrl.searchParams.delete("token");
      currentUrl.hash = "";
      window.history.replaceState(null, "", currentUrl.pathname + currentUrl.search);
      if (error || !data?.authorized) {
        setMessage("Não foi possível liberar esta consulta. O link pode estar incorreto, vencido ou revogado. Solicite uma nova autorização ao responsável da Trópicos.");
      } else {
        setResult(data as BobinaResult);
      }
      setLoading(false);
    }

    lookup();
    return () => { active = false; };
  }, []);

  return (
    <main style={styles.page}>
      <section style={styles.card}>
        <header style={styles.header}>
          <div style={styles.brandMark}>T</div>
          <div>
            <div style={styles.brand}>TRÓPICOS INDUSTRIAL</div>
            <div style={styles.subtitle}>Consulta autorizada de bobina</div>
          </div>
        </header>

        {loading ? (
          <div style={styles.state}>
            <LoaderCircle size={25} style={{ animation: "spin 1s linear infinite" }} />
            <strong>Validando autorização...</strong>
            <span>Aguarde enquanto verificamos o acesso.</span>
          </div>
        ) : result ? (
          <>
            <div style={styles.success}>
              <CheckCircle2 size={19} />
              <div>
                <strong>Acesso autorizado</strong>
                <span>Informações disponibilizadas para consulta.</span>
              </div>
            </div>
            <div style={styles.numberLabel}>BOBINA</div>
            <h1 style={styles.number}>{String(result.bobina_number)}</h1>
            <div style={styles.customer}>Acesso liberado para: <strong>{result.customer_name}</strong></div>
            <div style={styles.data}>
              {fields.map(([key, label]) => {
                const value = result.label?.[key];
                if (value === undefined || value === null || String(value).trim() === "") return null;
                return (
                  <div style={styles.row} key={key}>
                    <span>{label}</span>
                    <strong>{String(value)}</strong>
                  </div>
                );
              })}
            </div>
            <div style={styles.expiry}>
              <ShieldCheck size={15} />
              Link válido até {new Date(result.expires_at).toLocaleString("pt-BR")}
            </div>
          </>
        ) : (
          <div style={styles.state}>
            <AlertCircle size={27} color="#b45349" />
            <strong>Consulta não disponível</strong>
            <span>{message}</span>
          </div>
        )}
        <footer style={styles.footer}>TRÓPICOS INDUSTRIAL · INFORMAÇÕES DE RASTREABILIDADE</footer>
      </section>
    </main>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: { minHeight: "100vh", display: "grid", placeItems: "center", padding: 20, background: "#f1f5f8", fontFamily: "'DM Sans', Arial, sans-serif", color: "#18334b" },
  card: { width: "100%", maxWidth: 560, background: "#fff", border: "1px solid #e2e9ef", borderRadius: 16, padding: "26px 28px", boxShadow: "0 12px 36px #18344d12" },
  header: { display: "flex", alignItems: "center", gap: 12, paddingBottom: 20, borderBottom: "1px solid #edf1f4" },
  brandMark: { width: 42, height: 42, borderRadius: 11, display: "grid", placeItems: "center", background: "#173e5d", color: "#fff", fontSize: 21, fontWeight: 800 },
  brand: { fontSize: 12, fontWeight: 800, letterSpacing: 1.3 },
  subtitle: { color: "#8795a3", fontSize: 11, marginTop: 4 },
  state: { minHeight: 230, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, textAlign: "center", color: "#36536c" },
  success: { display: "flex", gap: 10, alignItems: "center", marginTop: 22, padding: 13, borderRadius: 9, background: "#eef8f2", color: "#26744e" },
  "success span": { display: "block", fontSize: 11, marginTop: 3, color: "#628c76" },
  numberLabel: { marginTop: 25, color: "#8b99a6", fontSize: 10, fontWeight: 800, letterSpacing: 1.5 },
  number: { margin: "5px 0 4px", fontSize: 30, color: "#173e5d" },
  customer: { color: "#738394", fontSize: 12, paddingBottom: 18, borderBottom: "1px solid #edf1f4" },
  data: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 0 },
  row: { display: "flex", flexDirection: "column", gap: 5, padding: "14px 8px", borderBottom: "1px solid #edf1f4", minWidth: 0 },
  "row span": { color: "#8b99a6", fontSize: 10 },
  "row strong": { color: "#2d465c", fontSize: 13, overflowWrap: "anywhere" },
  expiry: { display: "flex", alignItems: "center", gap: 7, marginTop: 18, color: "#6f8190", fontSize: 10 },
  footer: { borderTop: "1px solid #edf1f4", marginTop: 24, paddingTop: 16, color: "#a0acb6", fontSize: 9, letterSpacing: .7, textAlign: "center" },
};
