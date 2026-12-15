"""Gera os pacotes de setor do template (app/desafio-genie/config/setores/<setor>/), sem dado de empresa.

Uso: python3 -I scripts/gerar_setores.py
Para cada dados/setores/<setor>.json roda dados/gerar_dados.py com marcadores no lugar da empresa e do catálogo:
  __EMPRESA__, __EMPRESA_CURTA__, __EMBAIXADORES__, __CANAL__ (textos) e __FQ__ (catálogo.schema no SQL).
O servidor troca os marcadores pelos valores do wizard de configuração (server/setup.ts).
Saídas por setor: missoes.json, tabelas.sql, vocabulario.json e setor.json (resumo para o wizard).
"""
import glob, json, os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEST = os.path.join(ROOT, "app", "desafio-genie", "config", "setores")


def main():
    os.makedirs(DEST, exist_ok=True)
    indice = []
    for path in sorted(glob.glob(os.path.join(ROOT, "dados", "setores", "*.json"))):
        cfg = json.load(open(path, encoding="utf-8"))
        s = cfg["setor"]
        out = os.path.join(DEST, s["id"])
        r = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "dados", "gerar_dados.py"), path, out, "__FQ__"], capture_output=True, text=True)
        if r.returncode != 0:
            sys.exit(f"{s['id']}: {r.stderr[-800:]}")
        # The wizard summary is in Portuguese: translated fields come as {"pt", "en", "es"}.
        def pt(v):
            if isinstance(v, dict) and "pt" in v:
                return v["pt"]
            if isinstance(v, list):
                return [pt(x) for x in v]
            if isinstance(v, dict):
                return {k: pt(x) for k, x in v.items()}
            return v
        m = pt(json.load(open(os.path.join(out, "missoes.json"), encoding="utf-8")))
        voc = json.load(open(os.path.join(out, "vocabulario.json"), encoding="utf-8"))
        quiz = next((x["quiz"] for x in m["missoes"] if x.get("quiz") and x["codigo"] == "M2"), None)
        resumo = {
            "id": s["id"], "nome": s["nome"], "descricao": s["descricao"],
            "rotulo": m["operacao"]["rotulo"], "descricao_genie": cfg.get("usina", {}).get("descricao", "usina siderúrgica"),
            "areas": [{"area": a["area"], "meta": a["meta"]} for a in cfg["areas"]],
            "tabelas": sorted(voc["tabelas"].values()), "pergunta_exemplo": m["operacao"]["pergunta_exemplo"],
            "quiz_exemplo": {"pergunta": quiz["pergunta"], "opcoes": quiz["opcoes"]} if quiz else None,
        }
        json.dump(resumo, open(os.path.join(out, "setor.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        indice.append({"id": s["id"], "nome": s["nome"], "descricao": s["descricao"]})
        print(s["id"], r.stdout.strip().splitlines()[0])
    json.dump(indice, open(os.path.join(DEST, "indice.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
