# Rainbow CSV [Secured]

`Rainbow CSV [Secured]` ist eine reduzierte VS-Code-Extension, die nur noch statisches Syntax-Highlighting fuer CSV-aehnliche Textdateien bereitstellt.

Die Extension enthaelt bewusst keine Runtime-Features mehr. Insbesondere entfernt sind:

- RBQL und sonstige Query-Funktionen
- Webviews und Browser-spezifische Oberflaechen
- dynamische Separator-Auswahl
- Autodetection fuer Plaintext
- Alignment-, Preview-, Lint- und Column-Tracking-Features
- Commands, Menues und Hover-/Semantic-Token-Runtime

## Unterstuetzte Dialekte

- `csv` fuer `.csv`
- `tsv` fuer `.tsv` und `.tab`
- `csv (semicolon)`
- `csv (pipe)`
- `csv (whitespace)`

## Eigene Dateiendungen zuordnen

Wenn du weitere Dateiendungen statisch einem vorhandenen Dialekt zuordnen willst, kannst du das ueber `files.associations` machen:

```json
{
  "files.associations": {
    "*.dat": "csv (pipe)",
    "*.scsv": "csv (semicolon)"
  }
}
```

## Governance und Packaging

Dieses Repository verwendet:

- `pnpm@11.7.0` als alleinige Package-Manager-Control-Plane
- eine strikte `catalog:`-Versionierung ueber `pnpm-workspace.yaml`
- eine ESM-basierte, gestagte VSIX-Paketierung mit offiziellem `@vscode/vsce`

Die Manifest-Grenze ist auf statische Sprach- und Grammar-Contributions fuer aktuelle VS-Code-Versionen der `1.126`-Linie ausgerichtet.
