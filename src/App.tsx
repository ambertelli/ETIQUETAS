import { useEffect, useMemo, useState } from "react";
import { Boxes, ClipboardList, Copy, FileText, LayoutDashboard, Link2, Package, Plus, Printer, RefreshCw, Search, Settings2, ShieldCheck, Tag } from "lucide-react";
import Barcode from "react-barcode";
import { QRCodeSVG } from "qrcode.react";
import { supabase, UserRole } from "./lib/supabase";
import tropicosLogo from "../Trópicos assinatura.jpg";

type Product = { id: number; code: string; name: string; unit: string; };
type LabelModel = { id: number; name: string; width: number; height: number; purpose: string; };
type LabelData = { customer: string; paperType: string; lot: string; date: string; shift: string; bobNumber: string; measure: string; weight: string; operator: string; codeType: "barcode" | "qr"; };
type Recipe = { id: string; name: string; data: LabelData; };
type AdminJob = { id: string; bobina_number: string | number; label: Partial<LabelData> };
type AccessGrant = { id: string; job_id: string; customer_name: string; expires_at: string; revoked_at: string | null; created_at: string };

const initialProducts: Product[] = [
  { id: 1, code: "TRP-001", name: "Produto de demonstração", unit: "UN" },
  { id: 2, code: "EMB-010", name: "Caixa de embalagem", unit: "CX" },
];
const initialModels: LabelModel[] = [
  { id: 1, name: "Etiqueta padrão industrial", width: 100, height: 150, purpose: "Produtos, caixas e rastreabilidade" },
];

export default function App({ role }: { role: UserRole }) {
  const [section, setSection] = useState("Painel");
  const [products, setProducts] = useState(initialProducts);
  const [models] = useState(initialModels);
  const [query, setQuery] = useState("");
  const [productCode, setProductCode] = useState("");
  const [productName, setProductName] = useState("");
  const [notice, setNotice] = useState("Preencha os dados da etiqueta ou selecione uma receita compartilhada.");
  const emptyLabel: LabelData = { customer: "", paperType: "", lot: "", date: new Date().toLocaleDateString("pt-BR"), shift: "", bobNumber: "", measure: "", weight: "", operator: "", codeType: "barcode" };
  const [labelData, setLabelData] = useState<LabelData>(emptyLabel);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [recipeName, setRecipeName] = useState("");
  const [selectedRecipe, setSelectedRecipe] = useState("");
  const [sequenceStartNumber, setSequenceStartNumber] = useState("");
  const [sequenceSummary, setSequenceSummary] = useState("Sequência ainda não configurada para este mês.");
  const [sequenceLoading, setSequenceLoading] = useState(false);
  const [emitting, setEmitting] = useState(false);
  const [accessJobs, setAccessJobs] = useState<AdminJob[]>([]);
  const [accessGrants, setAccessGrants] = useState<AccessGrant[]>([]);
  const [selectedAccessJob, setSelectedAccessJob] = useState("");
  const [accessDays, setAccessDays] = useState("7");
  const [generatedAccessLink, setGeneratedAccessLink] = useState("");
  const [accessLoading, setAccessLoading] = useState(false);
  const currentSequenceDate = new Date();
  const currentSequenceYear = currentSequenceDate.getFullYear();
  const currentSequenceMonth = currentSequenceDate.getMonth() + 1;
  const filtered = useMemo(() => products.filter(p => (p.code + " " + p.name).toLowerCase().includes(query.toLowerCase())), [products, query]);

  useEffect(() => {
    let active = true;
    async function loadSharedRecipes() {
      const { data, error } = await supabase
        .from("recipes")
        .select("id, name, label_data")
        .eq("active", true)
        .order("name");
      if (!active) return;
      if (error) {
        setNotice("Não foi possível carregar as receitas compartilhadas: " + error.message);
        return;
      }
      setRecipes((data || []).map(item => ({
        id: item.id,
        name: item.name,
        data: item.label_data as LabelData,
      })));
    }
    loadSharedRecipes();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (role !== "admin") return;
    let active = true;
    async function loadSequence() {
      const { data, error } = await supabase
        .from("monthly_sequences")
        .select("start_number, next_number")
        .eq("sequence_year", currentSequenceYear)
        .eq("sequence_month", currentSequenceMonth)
        .maybeSingle();
      if (!active) return;
      if (error) {
        setSequenceSummary("Não foi possível consultar a sequência mensal.");
      } else if (data) {
        setSequenceStartNumber(String(data.start_number));
        setSequenceSummary("Próximo número disponível: " + data.next_number);
      } else {
        setSequenceSummary("Sequência ainda não configurada para este mês.");
      }
    }
    loadSequence();
    return () => { active = false; };
  }, [role, currentSequenceYear, currentSequenceMonth]);

 
  useEffect(() => {
    if (role !== "admin" || section !== "Acessos") return;
    let active = true;
    async function loadAccessData() {
      setAccessLoading(true);
      const { data, error } = await supabase.functions.invoke("bobina-access", { body: { action: "list" } });
      if (!active) return;
      if (error || !data || data.error) {
        setNotice(data?.error || error?.message || "Não foi possível carregar os acessos.");
      } else {
        setAccessJobs(data.jobs || []);
        setAccessGrants(data.grants || []);
      }
      setAccessLoading(false);
    }
    loadAccessData();
    return () => { active = false; };
  }, [role, section]);

  const configureSequence = async () => {
    const initial = Number(sequenceStartNumber);
    if (!Number.isSafeInteger(initial) || initial < 0) {
      setNotice("Informe um número inicial válido para a sequência.");
      return;
    }
    setSequenceLoading(true);
    const { error } = await supabase.rpc("configure_monthly_sequence", {
      p_year: currentSequenceYear,
      p_month: currentSequenceMonth,
      p_start_number: initial,
    });
    if (error) {
      setNotice("Não foi possível configurar a sequência: " + error.message);
    } else {
      setSequenceSummary("Próximo número disponível: " + initial);
      setNotice("Sequência mensal configurada. O número só avançará quando uma etiqueta for emitida.");
    }
    setSequenceLoading(false);
  };

  const emitLabel = async () => {
    if (!labelData.customer.trim() || !labelData.paperType.trim() || !labelData.lot.trim()) {
      setNotice("Preencha Cliente, Tipo de papel e Lote antes de emitir a etiqueta.");
      return;
    }
    setEmitting(true);
    const { data, error } = await supabase.rpc("emit_label", {
      p_recipe_id: selectedRecipe || null,
      p_label_data: { ...labelData },
    });
    if (error) {
      setNotice("Não foi possível emitir a etiqueta: " + error.message);
      setEmitting(false);
      return;
    }
    const issued = Array.isArray(data) ? data[0] : data;
    if (!issued?.bobina_number) {
      setNotice("O banco não retornou o número da etiqueta. Nenhuma impressão foi iniciada.");
      setEmitting(false);
      return;
    }
    const number = String(issued.bobina_number);
    setLabelData(current => ({ ...current, bobNumber: number }));
    setNotice("Etiqueta " + number + " emitida e registrada na fila compartilhada. A impressão física será ativada quando o computador servidor estiver configurado.");
    if (role === "admin") {
      setSequenceSummary("Próximo número disponível: " + (Number(issued.bobina_number) + 1));
    }
    setEmitting(false);
  };

 
  const refreshAccessData = async () => {
    setAccessLoading(true);
    const { data, error } = await supabase.functions.invoke("bobina-access", { body: { action: "list" } });
    if (error || !data || data.error) {
      setNotice(data?.error || error?.message || "Não foi possível atualizar os acessos.");
    } else {
      setAccessJobs(data.jobs || []);
      setAccessGrants(data.grants || []);
      setNotice("Lista de bobinas impressas e autorizações atualizada.");
    }
    setAccessLoading(false);
  };

  const issueAccess = async () => {
    const job = accessJobs.find(item => item.id === selectedAccessJob);
    const days = Number(accessDays);
    if (!job) { setNotice("Selecione uma bobina impressa."); return; }
    if (!Number.isInteger(days) || days < 1 || days > 30) { setNotice("A validade deve ser de 1 a 30 dias."); return; }
    const customerName = typeof job.label.customer === "string" ? job.label.customer : "";
    if (!customerName.trim()) { setNotice("A bobina selecionada não possui cliente registrado."); return; }
    setAccessLoading(true);
    setGeneratedAccessLink("");
    const { data, error } = await supabase.functions.invoke("bobina-access", {
      body: { action: "issue", job_id: job.id, customer_name: customerName, expires_at: new Date(Date.now() + days * 86400000).toISOString() },
    });
    if (error || !data || data.error || !data.token) {
      setNotice(data?.error || error?.message || "Não foi possível liberar o acesso.");
    } else {
      const url = new URL(window.location.href);
      url.search = "";
      url.searchParams.set("consulta-bobina", "1");
      url.hash = new URLSearchParams({ token: data.token }).toString();
      setGeneratedAccessLink(url.toString());
      setNotice("Acesso liberado. Copie o link agora: o token não poderá ser recuperado depois.");
      await refreshAccessData();
    }
    setAccessLoading(false);
  };

  const revokeAccess = async (grantId: string) => {
    if (!window.confirm("Confirma a revogação deste link? O cliente perderá o acesso imediatamente.")) return;
    setAccessLoading(true);
    const { data, error } = await supabase.functions.invoke("bobina-access", { body: { action: "revoke", grant_id: grantId } });
    if (error || !data || data.error) {
      setNotice(data?.error || error?.message || "Não foi possível revogar o acesso.");
    } else {
      setNotice("Acesso revogado.");
      await refreshAccessData();
    }
    setAccessLoading(false);
  };

  const copyAccessLink = async () => {
    try {
      await navigator.clipboard.writeText(generatedAccessLink);
      setNotice("Link copiado. Envie-o somente ao cliente autorizado.");
    } catch {
      setNotice("Não foi possível copiar automaticamente. Selecione e copie o link exibido.");
    }
  };

  const updateLabel = <K extends keyof LabelData>(field: K, value: LabelData[K]) => setLabelData(current => ({ ...current, [field]: value }));
  const saveRecipe = async () => {
    if (role !== "admin") { setNotice("Somente o administrador pode cadastrar receitas compartilhadas."); return; }
    if (!recipeName.trim()) { setNotice("Informe um nome para salvar esta receita."); return; }
    const missingFields = [
      !labelData.customer.trim() && "Cliente",
      !labelData.paperType.trim() && "Tipo de papel",
      !labelData.lot.trim() && "Lote (Nº BOB MP3)",
    ].filter(Boolean);
    if (missingFields.length) {
      setNotice("Preencha antes de salvar a receita: " + missingFields.join(", ") + ".");
      return;
    }
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) { setNotice("Sessão expirada. Entre novamente no sistema."); return; }
    const { data, error } = await supabase
      .from("recipes")
      .insert({ name: recipeName.trim(), label_data: { ...labelData }, created_by: userData.user.id })
      .select("id, name, label_data")
      .single();
    if (error) {
      setNotice(error.message.includes("recipes_name_lower_uidx")
        ? "Já existe uma receita com esse nome."
        : "Não foi possível salvar a receita: " + error.message);
      return;
    }
    const recipe = { id: data.id, name: data.name, data: data.label_data as LabelData };
    setRecipes(current => [...current, recipe].sort((a, b) => a.name.localeCompare(b.name)));
    setSelectedRecipe(recipe.id);
    setRecipeName("");
    setNotice("Receita salva no banco compartilhado. Ela ficará disponível para os demais usuários autorizados.");
  };
  const loadRecipe = (id: string) => {
    setSelectedRecipe(id);
    const recipe = recipes.find(item => String(item.id) === id);
    if (recipe) { setLabelData({ ...recipe.data, date: new Date().toLocaleDateString("pt-BR"), bobNumber: "", weight: "" }); setNotice("Receita carregada. Atualize o número da bobina e o peso para esta produção."); }
  };
  const addProduct = (event: React.FormEvent) => {
    event.preventDefault();
    if (!productCode.trim() || !productName.trim()) return;
    setProducts(current => [...current, { id: Date.now(), code: productCode.trim(), name: productName.trim(), unit: "UN" }]);
    setProductCode(""); setProductName("");
    setNotice("Produto adicionado nesta sessão de demonstração.");
  };

  const nav = [
    { name: "Painel", icon: LayoutDashboard },
    { name: "Produtos", icon: Package },
    { name: "Modelos", icon: Tag },
    { name: "Imprimir", icon: Printer },
    { name: "Histórico", icon: ClipboardList },
    ...(role === "admin" ? [{ name: "Acessos", icon: ShieldCheck }] : []),
  ];

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Tag size={22}/></div><div><strong>TRÓPICOS</strong><span>ETIQUETAS INDUSTRIAIS</span></div></div>
      <div className="side-caption">MENU PRINCIPAL</div>
      <nav>{nav.map(item => { const Icon = item.icon; return <button key={item.name} className={section === item.name ? "nav-item active" : "nav-item"} onClick={() => setSection(item.name)}><Icon size={18}/><span>{item.name}</span>{item.name === "Imprimir" && <span className="nav-dot"/>}</button>; })}</nav>
      <div className="sidebar-bottom"><div className="connection"><span className="connection-dot"/> Interface local ativa</div><div className="user-chip"><div className="avatar">T</div><div><b>Trópicos Industrial</b><small>{role === "admin" ? "Administrador" : "Operador"}</small></div></div></div>
    </aside>
    <main className="main">
      <header className="topbar"><div><span className="eyebrow">GESTÃO INDUSTRIAL</span><h1>{section}</h1></div><div className="top-actions"><span className="system-status"><i/> Sistema em configuração</span><button className="icon-button" title="Configurações"><Settings2 size={19}/></button></div></header>
      <div className="content">
        <div className="notice"><span className="notice-icon">i</span><span>{notice}</span></div>
        {section === "Painel" && <>
          <div className="welcome"><div><span className="eyebrow light">CENTRAL DE ETIQUETAGEM</span><h2>Identificação precisa.<br/>Produção rastreável.</h2><p>Crie modelos, organize seus produtos e prepare etiquetas para impressão.</p></div><div className="welcome-art"><div className="label-preview"><div className="preview-top">TRÓPICOS INDUSTRIAL</div><b>PRODUTO EXEMPLO</b><span>COD: TRP-001</span><div className="fake-bars">▥ ▥ ▥ ▥ ▥ ▥ ▥</div><small>LOTE: 000123 · QTD: 24 UN</small></div></div></div>
          <div className="section-heading"><div><h3>Visão geral</h3><p>Resumo do ambiente de etiquetagem</p></div></div>
          <div className="stats-grid"><Stat icon={<Package/>} label="Produtos cadastrados" value={products.length.toString()} tone="blue"/><Stat icon={<Tag/>} label="Modelos de etiqueta" value={models.length.toString()} tone="violet"/><Stat icon={<Printer/>} label="Trabalhos de impressão" value="0" tone="amber"/><Stat icon={<Boxes/>} label="Categorias de uso" value="4" tone="green"/></div>
          <div className="dashboard-grid"><div className="panel"><div className="panel-head"><div><h3>Acesso rápido</h3><p>Comece por uma das principais atividades</p></div></div><div className="quick-grid"><Quick icon={<Package/>} title="Cadastrar produto" desc="Adicionar item ao catálogo" onClick={() => setSection("Produtos")}/><Quick icon={<Tag/>} title="Criar modelo" desc="Configurar tamanho e campos" onClick={() => setSection("Modelos")}/><Quick icon={<Printer/>} title="Preparar impressão" desc="Selecionar etiqueta e quantidade" onClick={() => setSection("Imprimir")}/></div></div><div className="panel printer-panel"><div className="printer-icon"><Printer size={24}/></div><h3>Estação de impressão</h3><p>Argox OS-2140</p><span className="pill pending">Aguardando configuração</span><small>Conexão USB · Windows 10 Pro</small></div></div>
        </>}
        {section === "Produtos" && <><div className="section-heading"><div><h3>Cadastro de produtos</h3><p>Catálogo utilizado no preenchimento das etiquetas</p></div></div><div className="panel"><form className="product-form" onSubmit={addProduct}><label>Código<input value={productCode} onChange={e=>setProductCode(e.target.value)} placeholder="Ex.: TRP-002" required/></label><label>Descrição do produto<input value={productName} onChange={e=>setProductName(e.target.value)} placeholder="Nome ou descrição" required/></label><button className="primary"><Plus size={17}/> Adicionar produto</button></form><div className="table-toolbar"><div><b>Produtos cadastrados</b><span>{products.length} registros de demonstração</span></div><div className="searchbox"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar produto"/></div></div><div className="table-wrap"><table><thead><tr><th>CÓDIGO</th><th>DESCRIÇÃO</th><th>UNIDADE</th><th>STATUS</th></tr></thead><tbody>{filtered.map(p=><tr key={p.id}><td className="mono">{p.code}</td><td><b>{p.name}</b></td><td>{p.unit}</td><td><span className="pill active-pill">Cadastrado</span></td></tr>)}</tbody></table></div></div></>}
        {section === "Modelos" && <><div className="section-heading"><div><h3>Modelos de etiquetas</h3><p>Dimensões configuráveis — nenhum tamanho é fixado no sistema</p></div><button className="primary" onClick={()=>setNotice("O editor visual de modelos será implementado na próxima etapa.")}><Plus size={17}/> Novo modelo</button></div><div className="model-grid">{models.map(m=><div className="panel model-card" key={m.id}><div className="model-top"><div className="model-icon"><Tag/></div><span className="pill active-pill">Modelo base</span></div><h3>{m.name}</h3><p>{m.purpose}</p><div className="dimensions"><span><b>{m.width} × {m.height} mm</b><small>Formato inicial configurado</small></span><FileText size={20}/></div><button className="secondary" onClick={()=>setNotice("A edição de campos e layout será liberada na etapa do editor.")}>Configurar modelo</button></div>)}</div></>}
        {section === "Imprimir" && <><div className="section-heading"><div><h3>Central de impressão</h3><p>Preenchimento pelo operador · etiqueta 100 × 150 mm</p></div></div>{role === "admin" && <div className="panel" style={{ marginBottom: 15 }}><h3>Numeração mensal · {String(currentSequenceMonth).padStart(2, "0")}/{currentSequenceYear}</h3><p style={{ color: "#81909d", fontSize: 11 }}>{sequenceSummary}</p><div style={{ display: "flex", gap: 10, alignItems: "end", flexWrap: "wrap" }}><label className="field" style={{ flex: "1 1 180px", marginTop: 0 }}>Número inicial do mês<input type="number" min="0" step="1" value={sequenceStartNumber} onChange={e => setSequenceStartNumber(e.target.value)} placeholder="Ex.: 1500" /></label><button className="secondary" type="button" disabled={sequenceLoading} onClick={configureSequence}>{sequenceLoading ? "Salvando..." : "Configurar sequência"}</button></div><small style={{ color: "#8795a2", display: "block", marginTop: 8 }}>A sequência é compartilhada entre todos os dispositivos. Depois da primeira emissão, não será possível reiniciar o mês.</small></div>}<div className="print-layout"><div className="panel"><h3>Dados da etiqueta</h3>
            <div className="recipe-tools"><label className="field">Receita cadastrada<select value={selectedRecipe} onChange={e=>loadRecipe(e.target.value)}><option value="">Preencher manualmente</option>{recipes.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>{role === "admin" && <div className="recipe-save"><input value={recipeName} onChange={e=>setRecipeName(e.target.value)} placeholder="Nome da receita (ex.: Papel kraft cliente X)"/><button className="secondary" type="button" onClick={saveRecipe}>Salvar receita compartilhada</button></div>}<small>Salve combinações frequentes. Ao carregar uma receita, você poderá trocar o número da bobina e o peso.</small></div>
            <div className="label-fields">
              <label className="field">Cliente<input value={labelData.customer} onChange={e=>updateLabel("customer",e.target.value)} placeholder="Nome do cliente"/></label>
              <label className="field">Tipo de papel<input value={labelData.paperType} onChange={e=>updateLabel("paperType",e.target.value)} placeholder="Tipo de papel"/></label>
              <label className="field">Lote (Nº BOB MP3)<input value={labelData.lot} onChange={e=>updateLabel("lot",e.target.value)} placeholder="Número do lote"/></label>
              <div className="two-fields"><label className="field">Data<input value={labelData.date} onChange={e=>updateLabel("date",e.target.value)} placeholder="DD/MM/AAAA"/></label><label className="field">Turno<input value={labelData.shift} onChange={e=>updateLabel("shift",e.target.value)} placeholder="Ex.: A"/></label></div>
              <label className="field">Nº Bobina formatada<input value={labelData.bobNumber} readOnly placeholder="Gerado automaticamente ao emitir"/></label>
              <div className="two-fields"><label className="field">Medida<input value={labelData.measure} onChange={e=>updateLabel("measure",e.target.value)} placeholder="Ex.: 1200 mm"/></label><label className="field">Peso<input value={labelData.weight} onChange={e=>updateLabel("weight",e.target.value)} placeholder="Ex.: 250 kg"/></label></div>
              <label className="field">Operador<input value={labelData.operator} onChange={e=>updateLabel("operator",e.target.value)} placeholder="Nome do operador"/></label>
              <label className="field">Identificação<select value={labelData.codeType} onChange={e=>updateLabel("codeType",e.target.value as "barcode"|"qr")}><option value="barcode">Código de barras</option><option value="qr">QR Code</option></select></label>
            </div>
            <div className="print-actions"><button className="secondary" type="button" onClick={()=>setNotice("Pré-visualização atualizada. Confira os dados antes de emitir.")}>Atualizar pré-visualização</button><button className="primary" type="button" disabled={emitting} onClick={emitLabel}><Printer size={17}/> {emitting ? "Emitindo..." : "Emitir etiqueta"}</button></div>
          </div><div className="panel preview-panel"><div className="panel-head"><div><h3>Pré-visualização</h3><p>Modelo Trópicos · 100 × 150 mm</p></div><span className="preview-badge">100 × 150 mm</span></div>
            <div className="print-label formatura-label live-label">
              <div className="tropicos-logo"><img src={tropicosLogo} alt="Trópicos Industrial" /></div>
              <div className="formatura-title">ETIQUETA DE BOBINA FORMATADA</div>
              <div className="label-data-row"><b>CLIENTE</b><span>{labelData.customer || " "}</span></div>
              <div className="label-data-row"><b>TIPO DE PAPEL</b><span>{labelData.paperType || " "}</span></div>
              <div className="label-data-row"><b>LOTE (Nº BOB MP3)</b><span>{labelData.lot || " "}</span></div>
              <div className="label-data-row two"><div><b>DATA</b><span>{labelData.date || " "}</span></div><div><b>TURNO</b><span>{labelData.shift || " "}</span></div></div>
              <div className="label-data-row"><b>Nº BOBINA FORMATADA</b><span>{labelData.bobNumber || " "}</span></div>
              <div className="label-data-row two"><div><b>MEDIDA</b><span>{labelData.measure || " "}</span></div><div><b>PESO</b><span>{labelData.weight || " "}</span></div></div>
              <div className="label-data-row"><b>OPERADOR</b><span>{labelData.operator || " "}</span></div>
              <div className="label-code">{labelData.codeType === "barcode" ? <Barcode value={labelData.bobNumber || labelData.lot || "TROPICOS"} format="CODE128" height={38} width={1.35} fontSize={10} margin={2} /> : <QRCodeSVG value={JSON.stringify({ cliente:labelData.customer, lote:labelData.lot, bobina:labelData.bobNumber, peso:labelData.weight, data:labelData.date })} size={88} level="M"/>}</div>
            </div><p className="preview-foot">A pré-visualização acompanha os campos preenchidos. A impressão real ainda depende da configuração e validação da Argox OS-2140.</p></div></div></>}
        {section === "Acessos" && role === "admin" && <>
          <div className="section-heading"><div><h3>Liberação temporária por bobina</h3><p>Somente bobinas com impressão confirmada podem receber um link de consulta.</p></div><button className="secondary" onClick={refreshAccessData} disabled={accessLoading}><RefreshCw size={16}/> Atualizar</button></div>
          <div className="panel" style={{ marginBottom: 16 }}>
            <h3>Gerar acesso para cliente</h3>
            <p style={{ color: "#81909d", fontSize: 12 }}>A lista contém até 100 bobinas com impressão confirmada. O link é exibido uma única vez nesta tela.</p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, alignItems: "end" }}>
              <label className="field">Bobina impressa
                <select value={selectedAccessJob} onChange={e => setSelectedAccessJob(e.target.value)}>
                  <option value="">Selecione uma bobina</option>
                  {accessJobs.map(job => <option key={job.id} value={job.id}>Bobina {job.bobina_number} · {String(job.label.customer || "Sem cliente")} · Lote {String(job.label.lot || "—")}</option>)}
                </select>
              </label>
              <label className="field">Validade (dias)
                <input type="number" min="1" max="30" step="1" value={accessDays} onChange={e => setAccessDays(e.target.value)} />
              </label>
              <button className="primary" type="button" disabled={accessLoading || !selectedAccessJob} onClick={issueAccess}><Link2 size={16}/> Liberar acesso</button>
            </div>
            {generatedAccessLink && <div style={{ marginTop: 16, padding: 14, border: "1px solid #d8e5ef", borderRadius: 10, background: "#f6f9fc" }}>
              <b style={{ display: "block", marginBottom: 8, color: "#173e5d" }}>Link temporário — copie e envie ao cliente</b>
              <input readOnly value={generatedAccessLink} onFocus={e => e.currentTarget.select()} style={{ width: "100%", boxSizing: "border-box", padding: 10, border: "1px solid #cbd7e1", borderRadius: 6, fontSize: 12 }} />
              <button className="secondary" type="button" style={{ marginTop: 10 }} onClick={copyAccessLink}><Copy size={15}/> Copiar link</button>
              <small style={{ display: "block", marginTop: 8, color: "#9a6a24" }}>O token não fica salvo para recuperação. Se perder o link, será necessário emitir outro.</small>
            </div>}
          </div>
          <div className="panel">
            <div className="panel-head"><div><h3>Autorizações emitidas</h3><p>Revogue imediatamente um link quando necessário.</p></div><span className="preview-badge">{accessGrants.length} registros</span></div>
            {accessLoading && <p>Carregando informações...</p>}
            {!accessLoading && accessGrants.length === 0 && <p style={{ color: "#81909d" }}>Nenhuma autorização encontrada.</p>}
            {accessGrants.length > 0 && <div className="table-wrap"><table><thead><tr><th>BOBINA / CLIENTE</th><th>EXPIRA EM</th><th>STATUS</th><th>AÇÃO</th></tr></thead><tbody>
              {accessGrants.map(grant => {
                const job = accessJobs.find(item => item.id === grant.job_id);
                const expired = new Date(grant.expires_at).getTime() <= Date.now();
                const activeGrant = !grant.revoked_at && !expired;
                return <tr key={grant.id}>
                  <td><b>{job ? "Bobina " + job.bobina_number : "Bobina registrada"}</b><small style={{ display: "block", color: "#81909d" }}>{grant.customer_name}</small></td>
                  <td>{new Date(grant.expires_at).toLocaleString("pt-BR")}</td>
                  <td><span className={activeGrant ? "pill active-pill" : "pill pending"}>{grant.revoked_at ? "Revogado" : expired ? "Expirado" : "Ativo"}</span></td>
                  <td>{activeGrant ? <button className="secondary" type="button" disabled={accessLoading} onClick={() => revokeAccess(grant.id)}>Revogar</button> : "—"}</td>
                </tr>;
              })}
            </tbody></table></div>}
          </div>
        </>}
        {section === "Histórico" && <div className="empty-state panel"><div className="empty-icon"><ClipboardList size={28}/></div><h3>Nenhuma impressão registrada</h3><p>Quando o agente de impressão estiver conectado, os trabalhos enviados aparecerão aqui.</p><button className="secondary" onClick={()=>setSection("Imprimir")}>Ir para impressão</button></div>}
        <footer>ETIQUETAS INDUSTRIAIS · TRÓPICOS <span>Versão inicial 0.1.0</span></footer>
      </div>
    </main>
  </div>;
}

function Stat({icon,label,value,tone}:{icon:React.ReactNode;label:string;value:string;tone:string}) { return <div className="stat-card"><div className={"stat-icon "+tone}>{icon}</div><div><strong>{value}</strong><span>{label}</span></div></div>; }
function Quick({icon,title,desc,onClick}:{icon:React.ReactNode;title:string;desc:string;onClick:()=>void}) { return <button className="quick-action" onClick={onClick}><div>{icon}</div><span><b>{title}</b><small>{desc}</small></span><span className="quick-arrow">›</span></button>; }
