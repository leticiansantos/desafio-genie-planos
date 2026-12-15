# Fontes: ArcelorMittal em números

Coleta feita em 07/12/2026. Somente documentos oficiais da ArcelorMittal (site institucional, site corporativo e relatórios publicados). Números que não constam em documento oficial não foram incluídos.

Convenções:
- Páginas citadas em `dados.json` são as páginas do PDF (p.).
- `trimestral`: `ordem` 1 = 3T26 (mais recente), 2 = 2T26, 3 = 3T25, 4 = 9M26, 5 = 9M25.
- Valores em US$ milhões, mil t (Kt convertido para mil t), US$/t e tCO2e conforme cada fonte.
- Quando a data de publicação não aparece no documento, a data usada foi indicada como metadado do arquivo ou como data de acesso.

## Arquivos

| Arquivo | Documento | Publicado em | Usado para |
|---|---|---|---|
| 2026-11-05_arcelormittal-3t26-earnings-release.pdf | Resultados do terceiro trimestre de 2026 (earnings release 3T26, 16 págs) | 05/11/2026 | Trimestral Brasil e Grupo (3T26, 2T26, 3T25, 9M26, 9M25); LTIF 9M26; destaques 3T26 |
| 2026-04-27_arcelormittal-fact-book-2025.pdf | Fact Book 2025 (60 págs) | 27/04/2026 (data no nome e metadado do PDF) | EBITDA 2025 Brasil e Grupo; EBITDA/t; aço bruto 2025 do Grupo e do Brasil; unidades de aço e de minério com produção 2025; capacidade do Brasil e Argentina; LTIF 2025 do Grupo |
| 2026-03-06_arcelormittal-annual-report-2025.pdf | Relatório anual 2025 (294 págs) | 06/03/2026 (metadado do PDF; data de publicação não confirmada) | Anual Brasil (receita, resultado operacional, depreciação, aço bruto, expedições, preço médio, minério cativo) e Grupo (receita, resultado, expedição, preço médio, minério) |
| 2026-10-21_arcelormittal-brasil-relatorio-sustentabilidade-2025.pdf | Relatório de Sustentabilidade ArcelorMittal Brasil 2025 (141 págs; período de 01/01/2025 a 31/12/2025) | Sem data impressa. Metadados: criado em 28/07/2026, modificado em 21/10/2026 (data do nome é a modificação) | Emissões (escopo 1 e intensidade), meta 2030, net zero 2050, segurança (lesões e fatalidades), empregados, Aterro Zero, destaques 2025, plano de investimentos, importações |
| 2026-12-07_brasil-home.html | Página inicial brasil.arcelormittal.com | Sem data (acesso 07/12/2026) | Logo do cabeçalho; referência de cor da marca (`--clr-primary`) |
| 2026-12-07_brasil-quem-somos.html | Quem somos (brasil.arcelormittal.com) | Sem data (acesso 07/12/2026) | 8 estados, 42% da produção nacional, 15,5 Mt de aço bruto, mais de 8 Mt de minério, destaques de 2025 do site, Fundação |
| 2026-12-07_brasil-nossos-negocios.html | Nossos negócios (brasil.arcelormittal.com) | Sem data (acesso 07/12/2026) | Segmentos (Aços Longos, Aços Planos, Mineração, BioFlorestas, Renováveis, Metálicos), 1.069 MW renováveis |
| 2026-12-07_brasil-operacoes.html | Operações (brasil.arcelormittal.com) | Sem data (acesso 07/12/2026) | Unidades de aços planos (Tubarão, Vega, Pecém, Contagem, Tuper, Tekno), centros logísticos, 35 unidades de longos |

Logo: `fontes/2026-12-07_logo-site-20-aniversario.png`. Convertido do AVIF usado no cabeçalho do site (567 x 167 px). O site não publica SVG desse logo.

## URLs

- Release 3T26: https://corporate.arcelormittal.com/media/news/regulatory-news/arcelormittal-reports-third-quarter-2026-results (PDF: https://cdn.arcelormittal.com/media/c4hccsdt/3q26-earnings-release-final.pdf)
- Fact Book 2025: https://cdn.arcelormittal.com/media/pich1gzk/factbook-2025-final-april-27.pdf
- Relatório anual 2025: https://cdn.arcelormittal.com/media/g5obzl05/annual-report-2025.pdf
- Relatório de Sustentabilidade 2025: https://brasil.arcelormittal.com/sala-imprensa/publicacoes-relatorios/brasil/relatorio-de-sustentabilidade-2025?asDoc
- Site Brasil: https://brasil.arcelormittal.com/ ; https://brasil.arcelormittal.com/arcelormittal-brasil/quem-somos ; https://brasil.arcelormittal.com/arcelormittal-brasil/quem-somos/nossos-negocios ; https://brasil.arcelormittal.com/arcelormittal-brasil/quem-somos/operacoes
- Cor da marca: https://brasil.arcelormittal.com/assets/css/main.min.css (`--clr-primary:#FF3700`)
- Logo (AVIF): https://brasil.arcelormittal.com/assets/images/arcelormittal-20-aniversario-2026.avif
- Investidores (índice): https://corporate.arcelormittal.com/investors

## Ressalvas e pontos não encontrados

1. Capacidade por unidade no Brasil: não publicada por unidade. O Fact Book mostra o gráfico de capacidade 2025 de 16,4 Mt somando Brasil e Argentina, sem o valor só do Brasil. O site dá 15,5 Mt para as plantas brasileiras. As duas cifras não são comparáveis diretamente.
2. Produção de minério: o site fala em "mais de 8 milhões de toneladas por ano" de capacidade (Andrade e Serra Azul). O Fact Book mostra produção cativa 2025 de 2,3 Mt (Andrade 2,0; Serra Azul 0,3). São medidas diferentes; ambas estão em `dados.json`.
3. Mineração no 3T26: o segmento Brasil inclui as minas de Andrade e Serra Azul, mas o release não traz volume de minério do Brasil separado. Por isso não há série trimestral de minério do Brasil.
4. Gonvarri: não aparece nas páginas de Brasil lidas. Não foi incluído.
5. Vitória x Serra: o Fact Book lista a unidade Tubarão em Vitória (ES). Não usamos "Serra" porque não consta em documento lido.
6. UF de Piracicaba: o Fact Book não traz a UF. O campo `uf` de Juiz de Fora / Piracicaba foi preenchido como "MG / SP", inferido do nome da cidade. Conferir antes de usar em produção.
7. Cidades de Contagem, Tuper e Tekno: o site cita só a sigla do estado (MG, SC e SP). Cidade marcada como não informada.
8. BioFlorestas: nenhum documento lido traz localização da unidade. Marcada como não informada.
9. Água: a tabela de captação de água (GRI 303-3, p.118 do relatório) não foi usada, porque a diagramação do PDF misturou colunas e os totais não ficaram confiáveis.
10. Escopo 1 e 2: a tabela GRI 305-4 traz 22.513.562,46 tCO2e para escopos 1 e 2, quase igual ao escopo 1 bruto da tabela GRI 305-1 (22.513.562,69). Os dois valores estão em `dados.json` com a fonte de cada um. Conferir antes de usar a soma.
11. Lesões: o relatório usa "taxa de lesões registradas" (3,46 por 1 milhão de horas, empregados, 2025), que não é o LTIF do release. Mantido com esse nome.
12. Números de site sem data (42% da produção nacional, 15,5 Mt, 8 Mt de minério, 1.069 MW, R$ 300 milhões da Fundação, 90 unidades comerciais, 14 centros logísticos): marcados como "sem data".
13. Escopo Brasil x LATAM: o relatório de sustentabilidade informa 15,14 Mt de aço produzido em operações LATAM. O release 3T26 define o segmento Brasil incluindo Argentina, Costa Rica e Venezuela. O anual 2025 informa 14.350 mil t de aço bruto no segmento Brasil. Não comparar essas bases sem conferir a definição de cada documento.
14. Valores do relatório de sustentabilidade em R$ (receita, EBITDA, resultado) não são comparáveis aos valores em US$ dos releases. Não misturar em análise.
15. Release 2T26 foi baixado para conferência e removido da pasta, pois o 2T26 já consta como coluna no release 3T26. Release 1T26 não foi baixado.

## Atualizar quando sair um trimestre novo

1. Baixe o release novo em corporate.arcelormittal.com/investors (Reports and presentations) para `fontes/`, com a data de publicação no nome.
2. Acrescente as linhas do trimestre novo em `fontes/dados.json` (segmento Brasil e grupo, com a fonte e a página) e o período em `ORDEM`, no `gerar_planos_geral.py`.
3. Gere o SQL de novo: `python3 -I gerar_planos_geral.py arcelor_planos_desafio_genie.planos_geral > planos-geral.sql` e rode no SQL Editor.
4. Ajuste "Último trimestre publicado" em `planos/agente-planos-em-numeros.json` e as perguntas de `planos/gerar_config_planos.py`, e atualize o agente com `scripts/criar_agente_planos.py ... <space_id>`.

Os PDFs e as páginas do site salvas (HTML) não vão para o git nem para o pacote: estão listados acima, com os links.
