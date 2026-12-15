/**
 * "Before -> after" questions for the "Seus dados" journey (Aprenda page): flat steel topics (quality, deliveries, yield, safety)
 * and one question about the public data of the group ("ArcelorMittal em números").
 */
type Par = { ruim: string; bom: string; porque: string };
export const PARES_DADOS: Record<'pt' | 'en' | 'es', Par[]> = {
  pt: [
    { ruim: 'Como está a qualidade?', bom: 'Quais os 3 tipos de desvio de qualidade que mais se repetiram em novembro, por linha?', porque: 'Pede um ranking curto e o recorte certo para decidir onde agir primeiro.' },
    { ruim: 'E as entregas?', bom: 'Qual o percentual de entregas no prazo por segmento de cliente em novembro, comparado com outubro?', porque: 'Tem métrica, período e comparação: a resposta já mostra onde o prazo escorregou.' },
    { ruim: 'E o rendimento?', bom: 'Qual o rendimento médio de cada linha em novembro, comparado com outubro?', porque: 'Liga o número a uma meta: quem lê a resposta sabe onde agir.' },
    { ruim: 'Teve incidente de segurança?', bom: 'Quantos registros de quase acidente foram feitos por área em novembro, comparado com outubro?', porque: 'Pede o recorte e a comparação: mostra onde o controle precisa de reforço.' },
    { ruim: 'Quanto a ArcelorMittal vendeu?', bom: 'No ArcelorMittal em números, quais foram as vendas, o EBITDA e a expedição de aço do segmento Brasil no 3T26, comparados com o 3T25?', porque: 'Pede a informação pública certa, com período e comparação: a resposta traz o que está publicado, com a fonte.' },
  ],
  en: [
    { ruim: 'How is quality?', bom: 'Which 3 types of quality deviation repeated the most in November, by line?', porque: 'It asks for a short ranking and the right breakdown to decide where to act first.' },
    { ruim: 'And the deliveries?', bom: 'What percentage of deliveries were on time by customer segment in November, compared with October?', porque: 'It has a metric, a period and a comparison: the answer shows where the deadline slipped.' },
    { ruim: 'And the yield?', bom: 'What was the average yield of each line in November, compared with October?', porque: 'It ties the number to a target, so whoever reads the answer knows where to act.' },
    { ruim: 'Was there a safety incident?', bom: 'How many near-miss reports were made by area in November, compared with October?', porque: 'It asks for the breakdown and the comparison: it shows where the control needs reinforcement.' },
    { ruim: 'How much did ArcelorMittal sell?', bom: 'In ArcelorMittal in numbers, what were sales, EBITDA and steel shipments of the Brazil segment in 3Q26, compared with 3Q25?', porque: 'It asks for the right public information, with period and comparison: the answer brings what is published, with the source.' },
  ],
  es: [
    { ruim: '¿Cómo está la calidad?', bom: '¿Cuáles son los 3 tipos de desvío de calidad que más se repitieron en noviembre, por línea?', porque: 'Pide un ranking corto y el desglose correcto para decidir dónde actuar primero.' },
    { ruim: '¿Y las entregas?', bom: '¿Qué porcentaje de entregas llegó a tiempo por segmento de cliente en noviembre, comparado con octubre?', porque: 'Tiene métrica, período y comparación: la respuesta muestra dónde se atrasó el plazo.' },
    { ruim: '¿Y el rendimiento?', bom: '¿Cuál fue el rendimiento medio de cada línea en noviembre, comparado con octubre?', porque: 'Liga el número a una meta: quien lee la respuesta sabe dónde actuar.' },
    { ruim: '¿Hubo incidente de seguridad?', bom: '¿Cuántos reportes de casi accidente se hicieron por área en noviembre, comparado con octubre?', porque: 'Pide el desglose y la comparación: muestra dónde el control necesita refuerzo.' },
    { ruim: '¿Cuánto vendió ArcelorMittal?', bom: 'En ArcelorMittal en números, ¿cuáles fueron las ventas, el EBITDA y los despachos de acero del segmento Brasil en el 3T26, comparados con el 3T25?', porque: 'Pide la información pública correcta, con período y comparación: la respuesta trae lo publicado, con la fuente.' },
  ],
};
