import { FormEvent, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { LogOut, LockKeyhole, LoaderCircle, AlertCircle } from "lucide-react";
import App from "./App";
import { supabase, UserRole } from "./lib/supabase";

type Profile = { role: UserRole; display_name: string };

export default function AuthGate() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return;
      if (sessionError) setError(sessionError.message);
      setSession(data.session);
      if (!data.session) setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      if (!nextSession) {
        setProfile(null);
        setLoading(false);
      } else {
        setLoading(true);
      }
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      if (!session?.user) {
        setProfile(null);
        setLoading(false);
        return;
      }
      const { data, error: profileError } = await supabase
        .from("profiles")
        .select("role, display_name")
        .eq("user_id", session.user.id)
        .single();
      if (!active) return;
      if (profileError) {
        setError("Não foi possível carregar seu perfil. Confira se a migração do Supabase foi aplicada.");
        setProfile(null);
      } else if (data && (data.role === "admin" || data.role === "operator")) {
        setProfile(data as Profile);
        setError("");
      } else {
        setError("Seu usuário não possui um perfil autorizado. Solicite ajuda ao administrador.");
        setProfile(null);
      }
      setLoading(false);
    }
    loadProfile();
    return () => { active = false; };
  }, [session]);

  async function signIn(event: FormEvent) {
    event.preventDefault();
    setWorking(true);
    setError("");
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (signInError) setError(signInError.message);
    setWorking(false);
  }

  async function signOut() {
    setWorking(true);
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) setError(signOutError.message);
    setWorking(false);
  }

  if (loading) {
    return <div style={styles.screen}><div style={styles.loading}><LoaderCircle size={25} /> Verificando acesso...</div></div>;
  }

  if (session && profile) {
    return <>
      <App role={profile.role} />
      <div style={styles.account}>
        <span style={styles.accountText}>{profile.display_name || session.user.email} · {profile.role === "admin" ? "Administrador" : "Operador"}</span>
        <button style={styles.logout} onClick={signOut} disabled={working} title="Sair do sistema"><LogOut size={15} /> Sair</button>
      </div>
    </>;
  }

  return <div style={styles.screen}>
    <form onSubmit={signIn} style={styles.card}>
      <div style={styles.logo}><LockKeyhole size={23} /></div>
      <div style={styles.eyebrow}>TRÓPICOS INDUSTRIAL</div>
      <h1 style={styles.title}>Etiquetas Industriais</h1>
      <p style={styles.subtitle}>Entre com seu usuário autorizado para acessar o sistema.</p>
      <label style={styles.label}>E-mail
        <input style={styles.input} type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} placeholder="seuemail@empresa.com" required />
      </label>
      <label style={styles.label}>Senha
        <input style={styles.input} type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Sua senha" required />
      </label>
      {error && <div style={styles.error}><AlertCircle size={16} />{error}</div>}
      <button style={styles.submit} type="submit" disabled={working}>{working ? "Entrando..." : "Entrar no sistema"}</button>
      <p style={styles.help}>Acesso liberado pelo administrador. Em caso de dificuldade, solicite suporte.</p>
    </form>
  </div>;
}

const styles: Record<string, React.CSSProperties> = {
  screen: { minHeight: "100vh", display: "grid", placeItems: "center", padding: 20, background: "linear-gradient(135deg,#102b46,#1d496b)", fontFamily: "'DM Sans',Arial,sans-serif" },
  card: { width: "100%", maxWidth: 410, background: "#fff", borderRadius: 16, padding: "34px 32px", boxShadow: "0 20px 60px #06192c55", display: "flex", flexDirection: "column", gap: 14 },
  logo: { width: 48, height: 48, display: "grid", placeItems: "center", borderRadius: 13, color: "#17344f", background: "#e7a83e" },
  eyebrow: { color: "#9a7a3d", fontSize: 10, fontWeight: 800, letterSpacing: 1.5, marginTop: 8 },
  title: { color: "#17344f", fontSize: 25, margin: 0, fontWeight: 800 },
  subtitle: { color: "#758596", fontSize: 13, lineHeight: 1.5, margin: "0 0 8px" },
  label: { display: "flex", flexDirection: "column", gap: 7, color: "#344b60", fontSize: 12, fontWeight: 700 },
  input: { width: "100%", boxSizing: "border-box", border: "1px solid #dce4eb", borderRadius: 8, padding: "12px 13px", fontSize: 14, outlineColor: "#6b94b3" },
  submit: { border: 0, borderRadius: 8, padding: 13, background: "#173e5d", color: "#fff", fontWeight: 700, fontSize: 13, cursor: "pointer", marginTop: 5 },
  error: { display: "flex", gap: 8, alignItems: "center", padding: 10, borderRadius: 7, color: "#9d3434", background: "#fff0ef", fontSize: 12, lineHeight: 1.4 },
  help: { textAlign: "center", color: "#98a4af", fontSize: 10, lineHeight: 1.5, margin: "4px 0 0" },
  loading: { display: "flex", alignItems: "center", gap: 12, color: "#fff", fontSize: 14 },
  account: { position: "fixed", zIndex: 10, right: 16, bottom: 16, display: "flex", alignItems: "center", gap: 10, padding: "8px 10px 8px 14px", borderRadius: 30, background: "#102b46", color: "#fff", boxShadow: "0 4px 18px #0003", fontFamily: "'DM Sans',Arial,sans-serif" },
  accountText: { fontSize: 11 },
  logout: { display: "flex", alignItems: "center", gap: 6, border: 0, borderRadius: 20, padding: "7px 10px", background: "#e7a83e", color: "#17344f", fontWeight: 700, cursor: "pointer", fontSize: 11 },
};
