# Whisper sem acesso ao Hugging Face

Quando o workspace não tem saída para a internet (Hugging Face bloqueado), o modelo de transcrição do Genie Pitch é baixado uma vez numa máquina com internet, enviado para um Volume do Unity Catalog e lido de lá pelo notebook `Whisper`.

## 1. Baixar o modelo (máquina com internet)

São 4 arquivos do repositório público `Systran/faster-whisper-medium`:

| Arquivo | Tamanho aproximado |
|---|---|
| `config.json` | poucos KB |
| `model.bin` | 1,5 GB |
| `tokenizer.json` | 2 MB |
| `vocabulary.txt` | 1 MB |

**Pelo navegador:** abra https://huggingface.co/Systran/faster-whisper-medium/tree/main e baixe os 4 arquivos (ícone de download ao lado de cada um). Guarde todos numa pasta `faster-whisper-medium`.

**Pelo terminal:**

```bash
python3 -m venv hf && source hf/bin/activate
pip install -U huggingface_hub
hf download Systran/faster-whisper-medium config.json model.bin tokenizer.json vocabulary.txt --local-dir faster-whisper-medium
```

Em versões antigas do `huggingface_hub`, o comando é `huggingface-cli download` com os mesmos argumentos.

Modelo menor: troque `medium` por `small` (o `model.bin` tem cerca de 480 MB). Transcreve mais rápido na CPU, com um pouco menos de precisão. Nesse caso, use `TAMANHO=small` no notebook `Whisper`.

## 2. Criar o Volume

No SQL Editor do workspace, com acesso de escrita no catálogo (o schema é o mesmo que a instalação usa; criar antes não atrapalha):

```sql
CREATE SCHEMA IF NOT EXISTS arcelor_planos_desafio_genie.desafio_genie COMMENT 'Desafio Genie: tabelas do programa';
CREATE VOLUME IF NOT EXISTS arcelor_planos_desafio_genie.desafio_genie.modelos COMMENT 'Desafio Genie: modelo de transcrição do Genie Pitch';
```

## 3. Enviar os arquivos

**Pela interface:** Catalog → `arcelor_planos_desafio_genie` → `desafio_genie` → Volumes → `modelos` → **Create directory** `faster-whisper-medium` → abra a pasta → **Upload to this volume** → os 4 arquivos.

**Pela CLI:**

```bash
databricks fs cp -r ./faster-whisper-medium dbfs:/Volumes/arcelor_planos_desafio_genie/desafio_genie/modelos/faster-whisper-medium --profile <perfil>
```

Confira que a pasta tem os 4 arquivos com os tamanhos da tabela.

## 4. Rodar a instalação

No Git folder, abra o `databricks.yml` e clique em **Deploy**. No job **Desafio Genie Planos · instalar**, preencha o campo **`STT_PASTA_MODELO`** com a pasta do Volume, por exemplo `/Volumes/arcelor_planos_desafio_genie/desafio_genie/modelos/faster-whisper-medium`, junto com os outros campos, e rode o job.

A instalação registra o Whisper a partir dessa pasta (sem Hugging Face) e cria o endpoint `planos-stt`, que fica pronto em 10 a 30 minutos, em segundo plano (Serving → `planos-stt`). Se faltar algum dos 4 arquivos, a pendência no fim diz qual.

## Se o PyPI também estiver bloqueado

O notebook instala `faster-whisper` e o `mlflow` com `%pip`, e o endpoint de serving instala `faster-whisper` e `ctranslate2` quando sobe. Se esses pacotes também não forem baixados, avise a Databricks: os pacotes podem ir junto, como arquivos `.whl` no mesmo Volume.
