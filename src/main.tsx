import React from "react";
import ReactDOM from "react-dom/client";
import AuthGate from "./AuthGate";
import BobinaLookup from "./BobinaLookup";
import "./styles.css";

const params = new URLSearchParams(window.location.search);
const isBobinaLookup = params.get("consulta-bobina") === "1";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>{isBobinaLookup ? <BobinaLookup /> : <AuthGate />}</React.StrictMode>
);
