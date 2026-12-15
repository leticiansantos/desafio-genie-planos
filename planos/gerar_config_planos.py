"""Gera a configuração do Desafio Genie ArcelorMittal Planos: areas.json (cliente, catálogo arcelor_planos_desafio_genie) e
areas-teste.json (teste interno, só quando o catálogo de teste é passado). Uso: python3 -I planos/gerar_config_planos.py [catálogo de teste]

A ArcelorMittal Planos ainda não fez workshop com as áreas: não há casos (sem casos.json) nem dados de área no lake.
Todas as áreas começam pelo "ArcelorMittal em números" (dados públicos), pela planilha e pelo SharePoint, e pedem o workshop
da área no app ("Quero um workshop para a minha área"). O app oferece português e inglês; o espanhol fica só no arquivo.

As áreas são as do setor aços planos (app/desafio-genie/config/setores/acos-planos/setor.json), com o "Outra" que o setor traz.
Não há bloco "banca" de propósito: sem ele, o pitch usa a banca padrão do app (banca de IA com a rubrica e as notas), sem persona,
sem nome de pessoa e sem foto (o ícone padrão aparece no lugar da foto).
"""
import json, os, sys

AQUI = os.path.dirname(os.path.abspath(__file__))
T = lambda pt, en, es: {"pt": pt, "en": en, "es": es}

MARCA = {
    "empresa": "ArcelorMittal Planos",
    "agente": T("ArcelorMittal em números", "ArcelorMittal in numbers", "ArcelorMittal en números"),
    "fonte": T("resultados do 3T26, Annual Report 2025, Relatório de Sustentabilidade 2025 e site institucional da ArcelorMittal Brasil",
               "3Q26 results, 2025 Annual Report, 2025 Sustainability Report and the ArcelorMittal Brazil website",
               "resultados del 3T26, Annual Report 2025, Informe de Sostenibilidad 2025 y sitio institucional de ArcelorMittal Brasil"),
    "fonte_curta": T("site e relatórios oficiais", "website and official reports", "sitio e informes oficiales"),
    "temas_agente": T("vendas, EBITDA, produção e expedição de aço do segmento Brasil e do grupo, unidades por segmento, aços planos, segurança, clima e as áreas do desafio",
                      "sales, EBITDA, steel production and shipments of the Brazil segment and the group, units by segment, flat steel, safety, climate and the challenge areas",
                      "ventas, EBITDA, producción y despachos de acero del segmento Brasil y del grupo, unidades por segmento, aceros planos, seguridad, clima y las áreas del desafío"),
    "programa": None,
}

# The areas of the flat steel sector (same names and order as app/desafio-genie/config/setores/acos-planos/setor.json).
AREAS = ["Comercial", "Suprimentos e Compras", "Qualidade", "Produção", "Segurança", "Financeiro e Controladoria",
         "Logística", "TI e Dados", "Outra"]
ident = lambda s: "".join(c if c.isalnum() else "_" for c in s.lower().translate(str.maketrans("áàâãéêíóôõúç", "aaaaeeiooouc"))).strip("_").replace("__", "_")[:40].rstrip("_")
GERAIS = [
    T("No ArcelorMittal em números, quais foram as vendas, o EBITDA e a expedição de aço do segmento Brasil no 3T26, comparados com o 3T25?",
      "In ArcelorMittal in numbers, what were sales, EBITDA and steel shipments of the Brazil segment in 3Q26, compared with 3Q25?",
      "En ArcelorMittal en números, ¿cuáles fueron las ventas, el EBITDA y los despachos de acero del segmento Brasil en el 3T26, comparados con el 3T25?"),
    T("No ArcelorMittal em números, como evoluiu o EBITDA por tonelada do Brasil e do grupo do 3T25 ao 3T26?",
      "In ArcelorMittal in numbers, how has EBITDA per tonne of Brazil and the group evolved from 3Q25 to 3Q26?",
      "En ArcelorMittal en números, ¿cómo evolucionó el EBITDA por tonelada de Brasil y del grupo del 3T25 al 3T26?"),
    T("No ArcelorMittal em números, quais são as unidades no Brasil por segmento e o que cada uma produz?",
      "In ArcelorMittal in numbers, what are the units in Brazil by segment and what does each one produce?",
      "En ArcelorMittal en números, ¿cuáles son las unidades en Brasil por segmento y qué produce cada una?"),
    T("No ArcelorMittal em números, qual foi a expedição de aços planos do segmento Brasil no 3T26, comparada com o 3T25?",
      "In ArcelorMittal in numbers, what was the flat steel shipment of the Brazil segment in 3Q26, compared with 3Q25?",
      "En ArcelorMittal en números, ¿cuál fue el despacho de aceros planos del segmento Brasil en el 3T26, comparado con el 3T25?"),
    T("No glossário de áreas do Desafio Genie, o que a minha área faz e que perguntas ela poderá fazer ao Genie?",
      "In the challenge's area glossary, what does my area do and what questions will it be able to ask Genie?",
      "En el glosario de áreas del desafío, ¿qué hace mi área y qué preguntas podrá hacerle a Genie?")]
AGENTE = [
    T("Compare vendas, EBITDA, produção de aço bruto e preço médio do segmento Brasil no 9M26 contra o 9M25 e explique as variações.",
      "Compare sales, EBITDA, crude steel production and average selling price of the Brazil segment in 9M26 versus 9M25 and explain the changes.",
      "Compara ventas, EBITDA, producción de acero bruto y precio medio del segmento Brasil en el 9M26 frente al 9M25 y explica las variaciones."),
    T("Monte um resumo executivo do 3T26 da ArcelorMittal: resultado do Brasil e do grupo, segurança e destaques de investimento no Brasil.",
      "Prepare an executive summary of ArcelorMittal's 3Q26: Brazil and group results, safety and investment highlights in Brazil.",
      "Prepara un resumen ejecutivo del 3T26 de ArcelorMittal: resultado de Brasil y del grupo, seguridad y destacados de inversión en Brasil."),
    T("Quais são as metas de segurança e de clima, e onde a ArcelorMittal Brasil está hoje em cada uma?",
      "What are the safety and climate goals, and where is ArcelorMittal Brazil today on each one?",
      "¿Cuáles son las metas de seguridad y de clima, y dónde está hoy ArcelorMittal Brasil en cada una?"),
    T("Quais perguntas cada área do desafio poderá fazer ao Genie depois do workshop, e por onde cada uma pode começar hoje?",
      "Which questions will each challenge area be able to ask Genie after its workshop, and where can each one start today?",
      "¿Qué preguntas podrá hacer cada área del desafío a Genie después del taller, y por dónde puede empezar cada una hoy?")]


def areas(catalogo, planilhas, teste=False):
    return {"_sobre": "Áreas do Desafio Genie ArcelorMittal Planos (áreas do setor aços planos). Nenhuma área tem dados no lake ainda (sem workshop com a Databricks): todas usam o ArcelorMittal em números, a planilha e o SharePoint. Nomes dos schemas são PROPOSTA a confirmar com a ArcelorMittal Planos.",
            "marca": MARCA, "catalogo_geral": f"{catalogo}.{'ws_planos_geral' if teste else 'planos_geral'}",
            "perguntas_gerais": GERAIS, "perguntas_agente": AGENTE, "schema_planilhas_padrao": planilhas(None),
            "areas": [{"nome": n, "workshop": None, "schemas_dados": [], "schema_planilhas": planilhas(n), "perguntas": []} for n in AREAS]}


def gravar(nome, obj):
    with open(os.path.join(AQUI, nome), "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)
        f.write("\n")


gravar("areas.json", areas("arcelor_planos_desafio_genie", lambda n: f"arcelor_planos_desafio_genie.planilhas_{ident(n)}" if n else "arcelor_planos_desafio_genie.planilhas_outras"))
# Internal test install (public data only): the catalog comes as an argument, so no internal name ships in the package.
if len(sys.argv) > 1:
    cat = sys.argv[1]
    gravar("areas-teste.json", areas(cat, lambda n: f"{cat}.ws_planilhas", teste=True))
print("ok", len(AREAS), "áreas, sem casos e sem bloco banca (banca padrão do app)")
