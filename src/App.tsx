import { useMemo, useState } from "react";
import { Barcode, Boxes, ClipboardList, FileText, LayoutDashboard, Package, Plus, Printer, Search, Settings2, Tag, Trash2 } from "lucide-react";

type Product = { id: number; code: string; name: string; unit: string; };
type LabelModel = { id: number; name: string; width: number; height: number; purpose: string; };

const initialProducts: Product[] = [
  { id: 1, code: "TRP-001", name: "Produto de demonstração", unit: "UN" },
  { id: 2, code: "EMB-010", name: "Caixa de embalagem", unit: "CX" },
];
const initialModels: LabelModel[] = [
  { id: 1, name: "Etiqueta padrão industrial", width: 100, height: 150, purpose: "Produtos, caixas e rastreabilidade" },
];

export default function App() {
  const [section, setSection] = useState("Painel");
  const [products, setProducts] = useState(initialProducts);
  const [models] = useState(initialModels);
  const [query, setQuery] = useState("");
  const [productCode, setProductCode] = useState("");
  const [productName, setProductName] = useState("");
  const [notice, setNotice] = useState("Ambiente inicial de demonstração. Os dados ainda ficam somente neste navegador.");
  const filtered = useMemo(() => products.filter(p => (p.code + " " + p.name).toLowerCase().includes(query.toLowerCase())), [products, query]);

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
  ];

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Tag size={22}/></div><div><strong>TRÓPICOS</strong><span>ETIQUETAS INDUSTRIAIS</span></div></div>
      <div className="side-caption">MENU PRINCIPAL</div>
      <nav>{nav.map(item => { const Icon = item.icon; return <button key={item.name} className={section === item.name ? "nav-item active" : "nav-item"} onClick={() => setSection(item.name)}><Icon size={18}/><span>{item.name}</span>{item.name === "Imprimir" && <span className="nav-dot"/>}</button>; })}</nav>
      <div className="sidebar-bottom"><div className="connection"><span className="connection-dot"/> Interface local ativa</div><div className="user-chip"><div className="avatar">T</div><div><b>Trópicos Industrial</b><small>Administrador</small></div></div></div>
    </aside>
    <main className="main">
      <header className="topbar"><div><span className="eyebrow">GESTÃO INDUSTRIAL</span><h1>{section}</h1></div><div className="top-actions"><span className="system-status"><i/> Sistema em configuração</span><button className="icon-button" title="Configurações"><Settings2 size={19}/></button></div></header>
      <div className="content">
        <div className="notice"><span className="notice-icon">i</span><span>{notice}</span></div>
        {section === "Painel" && <>
          <div className="welcome"><div><span className="eyebrow light">CENTRAL DE ETIQUETAGEM</span><h2>Identificação precisa.<br/>Produção rastreável.</h2><p>Crie modelos, organize seus produtos e prepare etiquetas para impressão.</p></div><div className="welcome-art"><div className="label-preview"><div className="preview-top">TRÓPICOS INDUSTRIAL</div><b>PRODUTO EXEMPLO</b><span>COD: TRP-001</span><div className="fake-bars">▥ ▥ ▥ ▥ ▥ ▥ ▥</div><small>LOTE: 000123 · QTD: 24 UN</small></div></div></div>
          <div className="section-heading"><div><h3>Visão geral</h3><p>Resumo do ambiente de etiquetagem</p></div></div>
          <div className="stats-grid"><Stat icon={<Package/>} label="Produtos cadastrados" value={products.length.toString()} tone="blue"/><Stat icon={<Tag/>} label="Modelos de etiqueta" value={models.length.toString()} tone="violet"/><Stat icon={<Printer/>} label="Trabalhos de impressão" value="0" tone="amber"/><Stat icon={<Boxes/>} label="Categorias de uso" value="4" tone="green"/></div>
          <div className="dashboard-grid"><div className="panel"><div className="panel-head"><div><h3>Acesso rápido</h3><p>Comece por uma das principais atividades</p></div></div><div className="quick-grid"><Quick icon={<Package/>} title="Cadastrar produto" desc="Adicionar item ao catálogo" onClick={() => setSection("Produtos")}/><Quick icon={<Tag/>} title="Criar modelo" desc="Configurar tamanho e campos" onClick={() => setSection("Modelos")}/><Quick icon={<Printer/>} title="Preparar impressão" desc="Selecionar etiqueta e quantidade" onClick={() => setSection("Imprimir")}/></div></div><div className="panel printer-panel"><div className="printer-icon"><Printer size={24}/></div><h3>Estação de impressão</h3><p>Argox OS-2140</p><span className="pill pending">Aguardando configuração</span><small>Conexão USB · Windows 11</small></div></div>
        </>}
        {section === "Produtos" && <><div className="section-heading"><div><h3>Cadastro de produtos</h3><p>Catálogo utilizado no preenchimento das etiquetas</p></div></div><div className="panel"><form className="product-form" onSubmit={addProduct}><label>Código<input value={productCode} onChange={e=>setProductCode(e.target.value)} placeholder="Ex.: TRP-002" required/></label><label>Descrição do produto<input value={productName} onChange={e=>setProductName(e.target.value)} placeholder="Nome ou descrição" required/></label><button className="primary"><Plus size={17}/> Adicionar produto</button></form><div className="table-toolbar"><div><b>Produtos cadastrados</b><span>{products.length} registros de demonstração</span></div><div className="searchbox"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar produto"/></div></div><div className="table-wrap"><table><thead><tr><th>CÓDIGO</th><th>DESCRIÇÃO</th><th>UNIDADE</th><th>STATUS</th></tr></thead><tbody>{filtered.map(p=><tr key={p.id}><td className="mono">{p.code}</td><td><b>{p.name}</b></td><td>{p.unit}</td><td><span className="pill active-pill">Cadastrado</span></td></tr>)}</tbody></table></div></div></>}
        {section === "Modelos" && <><div className="section-heading"><div><h3>Modelos de etiquetas</h3><p>Dimensões configuráveis — nenhum tamanho é fixado no sistema</p></div><button className="primary" onClick={()=>setNotice("O editor visual de modelos será implementado na próxima etapa.")}><Plus size={17}/> Novo modelo</button></div><div className="model-grid">{models.map(m=><div className="panel model-card" key={m.id}><div className="model-top"><div className="model-icon"><Tag/></div><span className="pill active-pill">Modelo base</span></div><h3>{m.name}</h3><p>{m.purpose}</p><div className="dimensions"><span><b>{m.width} × {m.height} mm</b><small>Formato inicial configurado</small></span><FileText size={20}/></div><button className="secondary" onClick={()=>setNotice("A edição de campos e layout será liberada na etapa do editor.")}>Configurar modelo</button></div>)}</div></>}
        {section === "Imprimir" && <><div className="section-heading"><div><h3>Central de impressão</h3><p>Prepare os dados antes de enviar à impressora local</p></div></div><div className="print-layout"><div className="panel"><h3>Dados da etiqueta</h3><label className="field">Produto<select><option>Selecione um produto</option>{products.map(p=><option key={p.id}>{p.code} — {p.name}</option>)}</select></label><label className="field">Modelo<select>{models.map(m=><option key={m.id}>{m.name} ({m.width} × {m.height} mm)</option>)}</select></label><div className="two-fields"><label className="field">Lote<input placeholder="Ex.: LT-2026-001"/></label><label className="field">Quantidade<input type="number" min="1" defaultValue="1"/></label></div><label className="field">Informações adicionais<input placeholder="Pedido, cliente, turno ou observação"/></label><button className="primary full" onClick={()=>setNotice("Pré-visualização demonstrativa. O envio físico será habilitado após instalar o agente Windows e configurar a linguagem da Argox.")}><Printer size={17}/> Pré-visualizar impressão</button></div><div className="panel preview-panel"><div className="panel-head"><div><h3>Pré-visualização</h3><p>Modelo de referência · 100 × 150 mm</p></div><span className="preview-badge">100 × 150 mm</span></div><div className="print-label formatura-label">
              <div className="formatura-title">5493 - ETIQUETA FORMAT ADEIRA</div>
              <div className="formatura-row"><b>DATA:</b><span className="blank-cell"></span><b>TURNO:</b><span className="blank-cell"></span></div>
              <div className="formatura-row"><b>TIPO PAPEL:</b><span className="blank-cell"></span><b>LOTE (Nº BOB MP3):</b><span className="blank-cell"></span></div>
              <div className="formatura-row"><b>Nº BOB FORMATADA:</b><span className="blank-cell"></span><b>PESO:</b><span className="blank-cell"></span></div>
              <div className="formatura-row split-row"><div><b>MEDIDA:</b><span className="blank-cell"></span></div><div><b>CLIENTE:</b><span className="blank-cell"></span></div></div>
              <div className="formatura-row operator-row"><b>OPERADOR:</b><span className="blank-cell"></span></div>
              <div className="formatura-status"><b>STATUS:</b><span>□ APROVADA</span><span>□ REPROVADA</span></div>
            </div><p className="preview-foot">Layout baseado na etiqueta enviada. Campos ficam em branco para preenchimento na operação; impressão física depende da configuração do agente e da Argox.</p></div></div></>}
        {section === "Histórico" && <div className="empty-state panel"><div className="empty-icon"><ClipboardList size={28}/></div><h3>Nenhuma impressão registrada</h3><p>Quando o agente de impressão estiver conectado, os trabalhos enviados aparecerão aqui.</p><button className="secondary" onClick={()=>setSection("Imprimir")}>Ir para impressão</button></div>}
        <footer>ETIQUETAS INDUSTRIAIS · TRÓPICOS <span>Versão inicial 0.1.0</span></footer>
      </div>
    </main>
  </div>;
}

function Stat({icon,label,value,tone}:{icon:React.ReactNode;label:string;value:string;tone:string}) { return <div className="stat-card"><div className={"stat-icon "+tone}>{icon}</div><div><strong>{value}</strong><span>{label}</span></div></div>; }
function Quick({icon,title,desc,onClick}:{icon:React.ReactNode;title:string;desc:string;onClick:()=>void}) { return <button className="quick-action" onClick={onClick}><div>{icon}</div><span><b>{title}</b><small>{desc}</small></span><span className="quick-arrow">›</span></button>; }
