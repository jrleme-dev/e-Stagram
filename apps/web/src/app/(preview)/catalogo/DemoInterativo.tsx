"use client";

import { useState } from "react";
import { Button, Dialog, Input, Tabs, Textarea, useToast } from "@/components/ui";

export function DemoInterativo() {
  const [aberto, setAberto] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [aba, setAba] = useState("a");
  const [carregando, setCarregando] = useState(false);
  const [texto, setTexto] = useState("");
  const { avisar } = useToast();

  return (
    <>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <Button onClick={() => setAberto(true)}>Abrir diálogo</Button>
        <Button variant="secondary" onClick={() => setSheet(true)}>Abrir sheet</Button>
        <Button variant="ghost" onClick={() => avisar("Denúncia enviada.")}>Mostrar toast</Button>
        <Button loading={carregando} onClick={() => { setCarregando(true); setTimeout(() => setCarregando(false), 1500); }}>Enviar (carregando)</Button>
      </div>
      <Tabs
        rotulo="Exemplo de abas"
        abas={[{ id: "a", rotulo: "Seguindo" }, { id: "b", rotulo: "Geral" }]}
        ativa={aba}
        onChange={setAba}
      >
        <p style={{ padding: 16 }}>Conteúdo da aba {aba === "a" ? "Seguindo" : "Geral"}. Use as setas, Home e End.</p>
      </Tabs>
      <Textarea label="Bio" hint="Até 160 caracteres." value={texto} onChange={(e) => setTexto(e.target.value)} counter={<span>{Array.from(texto).length}/160</span>} />
      <Dialog
        aberto={aberto}
        onFechar={() => setAberto(false)}
        titulo="Excluir publicação?"
        acoes={<>
          <Button variant="ghost" onClick={() => setAberto(false)}>Cancelar</Button>
          <Button variant="danger" onClick={() => { setAberto(false); avisar("Publicação excluída."); }}>Excluir</Button>
        </>}
      >
        <p>A publicação sai do feed. Esta ação não pode ser desfeita por você.</p>
      </Dialog>
      <Dialog aberto={sheet} onFechar={() => setSheet(false)} titulo="Denunciar" variante="sheet" acoes={<Button onClick={() => setSheet(false)}>Revisar e enviar</Button>}>
        <Input label="Detalhe (opcional)" />
      </Dialog>
    </>
  );
}
