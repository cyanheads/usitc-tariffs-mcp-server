<div align="center">
  <h1>@cyanheads/usitc-tariffs-mcp-server</h1>
  <p><b>Search USITC tariff schedules, inspect heading trees, and look up published duty rates via MCP. STDIO or Streamable HTTP.</b>
  <div>6 Tools • 0 Resources • 0 Prompts</div>
  </p>
</div>

<div align="center">

[![Version](https://img.shields.io/badge/Version-0.2.0-blue.svg?style=flat-square)](./CHANGELOG.md) [![License](https://img.shields.io/badge/License-Apache%202.0-orange.svg?style=flat-square)](./LICENSE) [![Docker](https://img.shields.io/badge/Docker-ghcr.io-2496ED?style=flat-square&logo=docker&logoColor=white)](https://github.com/users/cyanheads/packages/container/package/usitc-tariffs-mcp-server) [![MCP SDK](https://img.shields.io/badge/MCP%20SDK-^2.4.0-green.svg?style=flat-square)](https://modelcontextprotocol.io/) [![npm](https://img.shields.io/npm/v/@cyanheads/usitc-tariffs-mcp-server?style=flat-square&logo=npm&logoColor=white)](https://www.npmjs.com/package/@cyanheads/usitc-tariffs-mcp-server) [![TypeScript](https://img.shields.io/badge/TypeScript-^7.0.2-3178C6.svg?style=flat-square)](https://www.typescriptlang.org/) [![Bun](https://img.shields.io/badge/Bun-v1.4.4-blueviolet.svg?style=flat-square)](https://bun.sh/)

</div>

<div align="center">

[![Install in Claude Desktop](https://img.shields.io/badge/Install_in-Claude_Desktop-D97757?style=for-the-badge&logo=anthropic&logoColor=white)](https://github.com/cyanheads/usitc-tariffs-mcp-server/releases/latest/download/usitc-tariffs-mcp-server.mcpb) [![Install in Cursor](https://cursor.com/deeplink/mcp-install-dark.svg)](https://cursor.com/en/install-mcp?name=usitc-tariffs-mcp-server&config=eyJjb21tYW5kIjoibnB4IiwiYXJncyI6WyIteSIsIkBjeWFuaGVhZHMvdXNpdGMtdGFyaWZmcy1tY3Atc2VydmVyIl19) [![Install in VS Code](https://img.shields.io/badge/VS_Code-Install_Server-0098FF?style=for-the-badge&logo=visualstudiocode&logoColor=white)](https://vscode.dev/redirect?url=vscode:mcp/install?%7B%22name%22%3A%22usitc-tariffs-mcp-server%22%2C%22command%22%3A%22npx%22%2C%22args%22%3A%5B%22-y%22%2C%22%40cyanheads%2Fusitc-tariffs-mcp-server%22%5D%7D)

[![Framework](https://img.shields.io/badge/Built%20on-@cyanheads/mcp--ts--core-67E8F9?style=flat-square)](https://www.npmjs.com/package/@cyanheads/mcp-ts-core)

</div>

<div align="center">

**Public Hosted Server:** [https://usitc-tariffs.caseyjhand.com/mcp](https://usitc-tariffs.caseyjhand.com/mcp)

</div>

---

## Overview

The U.S. Harmonized Tariff Schedule from the [USITC](https://hts.usitc.gov/). Search commodity descriptions, inspect classification ancestry, read published base duty columns, and investigate partial Chapter 99 evidence. Runs as a stdio process, a local Streamable HTTP server, or the public hosted endpoint above; no upstream account or API key is required.

### Tools

| Tool | Description |
|:---|:---|
| `usitc_search_hts` | Find flat published matches for commodity text or HTS identifiers |
| `usitc_get_heading` | Inspect classification ancestry, descendants, and inherited-rate sources |
| `usitc_browse_chapter` | Browse chapter headings and counts, or read published section and chapter notes |
| `usitc_lookup_duty_rate` | Retrieve every published base duty column for an exact rate or statistical line |
| `usitc_check_additional_duties` | Research Chapter 99 evidence by base commodity or read passages indexed for a Chapter 99 heading |
| `usitc_list_reference` | Decode identifiers, program symbols, chapters, units, and edition metadata |

## Capability reference

### `usitc_search_hts` <sub>tool</sub>

- Supply commodity text or a 4-, 6-, 8-, or 10-digit HTS identifier as `query`. Identifiers accept bare digits or consistent dots, hyphens, or single spaces at the conventional boundaries. The dotted compact suffix form `8507.60.0030` also works. Short numbers and decimals such as `850` and `3.5` are keyword searches and can match tariff descriptions.
- Optional `codePrefix` keeps only matches with a published number under a two-digit chapter or a 4-, 6-, or 8-digit code. To look up a chapter directly, use `usitc_browse_chapter`. Text matches rank by the count of distinct query words occurring as whole words in each row's description. Ties and identifier searches follow source order. `limit` defaults to 25, with at most 100 items per page. Follow `page.nextCursor` with the same arguments.
- Returns `context: "flat_search_matches"` and rows with `ratesResolved: false`. Use heading lookup for ancestry and duty lookup for resolved base columns; no matches is a successful empty result.

---

### `usitc_get_heading` <sub>tool</sub>

- Supply a four-, six-, eight-, or ten-digit `code` using the identifier formats above. A ten-digit code selects that statistical line and its indented descendants. Optional returned `nodeId` selects an exact node. `limit` defaults to 10, at most 100 per page.
- Returns flat source-order `nodes` with `parentId`, executable `parentFollowUp`, and `resolvedRates` states of `published`, `inherited`, or `not_published`. Published columns carry only `state` and `text`; inherited columns also name their source row with `sourceFollowUp`. Unnumbered superior rows remain part of the hierarchy; published subchapter titles are preserved separately in `sections`. A missing classification returns `found: false`.

---

### `usitc_browse_chapter` <sub>tool</sub>

- Required `chapter`: `01`–`99`, accepting one or two digits. `limit` defaults to 25, at most 100 entries per page.
- The default `view: "headings"` returns complete `rateLineCount` and `statisticalLineCount` per published subtree, counting a unique combined row's eight-digit relationship once. Published subchapter markers group following headings. Chapters 98 and 99 retain their actual numbered entries. Grouping requires a verified marker, and reserved chapters can return an empty collection.
- Use `view: "notes"` for chapters 01–98. The notes view pages whole passages from the verified section and chapter documents, in that order, and gives each document's source URL and retrieval time. Follow `page.nextCursor` with the same view, chapter, and limit. Reserved chapter 77 returns an empty notes collection. For Chapter 99, use `usitc_check_additional_duties`.

---

### `usitc_lookup_duty_rate` <sub>tool</sub>

- Supply an eight- or ten-digit `code` using the identifier formats above, with all leading zeros, and optionally an ISO alpha-2 `countryCode`. An absent eight-digit row resolves only through its unique published ten-digit row, preserving the source number. Ambiguous suffixes remain unresolved, and ten-digit requests require their exact published number.
- Returns General, Special, and Column 2 cells in `row.resolvedRates` with rate-source provenance, or `found: false`. Blank statistical cells inherit only from the matching eight-digit legal ancestor; blank never means zero or `Free`.
- `specialPrograms` preserves unmatched text and `parseCoverage`; Special-program membership remains `unknown`, and eligibility and column selection remain `not_determined`. With `countryCode`, `countryAssessment.column2Listing` reports membership in the reviewed General Note 3(b) list when the checked edition is the reviewed `2026HTSRev21` or one verified to carry identical General Note 3 text (`editionMatches: true`), and `unknown` otherwise; provenance stays on the reviewed edition. Country input does not select a rate or establish preference qualification.
- `chapter99Pointers.followUp` appears only for a found base commodity outside Chapter 99. A miss still returns guidance and the country assessment. For a Chapter 99 heading, use its code directly with `usitc_check_additional_duties`.

---

### `usitc_check_additional_duties` <sub>tool</sub>

- For a base commodity, supply an exact eight- or ten-digit `code` and optionally `countryCode`. Choose the default `candidates` view, `evidence` with a returned `candidateCode`, or `unmapped`. `limit` defaults to 10 (including passage fragments), at most 100 per page.
- `coverage.status` is always `partial`; the first candidates page carries `supportedGrammar` and the coverage facts, parser limitations, including the clearance limit, are in every page's `notices`, and unresolved evidence is in the unmapped view. Candidate `legalStatus` is `not_determined`. Unknown and different-country evidence remains visible; an empty candidate list never establishes clearance.
- Explicit “following” clauses can link directly owned numbered code lists to their governing heading, with separate passage follow-ups. Descriptive items remain qualified context. A co-mention is an exception only when the operative clause governs the matched code. Country labels use reviewed single-country China or Canada wording, including repeated matching scope in positive linking clauses. An opening exception that names only other Chapter 99 headings can leave country scope recognizable. Other exceptions, conditions and conflicting scopes remain unknown.
- To start from a Chapter 99 heading, pass its eight-digit `code` without country or candidate selectors. The default `passages` view lists exact mentions and both ends of parsed links in source order. Roles and list counts describe the source passages. Read the complete text before interpreting it.
- Follow returned `nextCall` and evidence `followUp` objects. For passages, supply `noteId` and optional `noteCursor` with the original code/country selectors, omitting `view`, `candidateCode`, and collection `cursor`; concatenate all `notesPage.fragments` across pages and inspect governing context.

---

### `usitc_list_reference` <sub>tool</sub>

- Required `topic`: `identifiers`, `spi`, `chapters`, `units`, or `releases`. `limit` defaults to 25, at most 100 entries per page.
- `spi` pages give edition-pinned General Note 3 provenance in `decoder`. SPI country membership remains unknown. For `units`, use the exact whole symbol. For example, `W kg` measures tungsten content and `V kg` measures vanadium content. Each unit cites General Note 3(g), General Statistical Note 4(d), or both. `decoder.sources` reports each reviewed edition and the other editions verified independently for that source. For chapter-specific units, consult the chapter statistical notes. Release records describe published editions without enabling historical tariff lookup.

## Features

Built on [`@cyanheads/mcp-ts-core`](https://github.com/cyanheads/mcp-ts-core): stdio and Streamable HTTP transports, pluggable auth (`none` / `jwt` / `oauth`), swappable storage (`in-memory`, `filesystem`, `Supabase`, `Cloudflare KV/R2/D1`), structured logging with optional OpenTelemetry tracing.

USITC-specific:

- Keyless access to the HTS application's undocumented interfaces, with paced requests and bounded retries.
- Published descriptions, rate strings, units, and footnotes preserved alongside legal ancestry. Unmapped row metadata omits top-level null entries. The separate upstream `addiitionalDuties` field is omitted when null.
- Edition-pinned Special Program Indicator decoding and partial Chapter 99 evidence research.
- No conclusive classification, preference qualification, duty stacking, combined-duty calculation, or current-enforceability determination. Confirm legal applicability against legal notes and current CBP/Federal Register guidance.

Agent-friendly output:

- Provenance — every result carries `release`, `source`, and `notices`; edition checks prevent detected cross-edition mixing, but do not prove atomic publication or current law.
- Complete continuation — pages expose `total`, `returned`, `effectiveLimit`, and `nextCursor`; every page but the last returns exactly `effectiveLimit` whole items (the requested limit, clamped to 100), and a clamped limit adds `Requested limit <n> was clamped to the 100-item page cap.` to `notice`. Cursors bind the original arguments and source snapshot, expire within 15 minutes, and can expire earlier after eviction or restart.
- Explicit uncertainty — `found`, rate states, partial coverage, and typed error reasons support branching without guessing. Restart the original call without cursors after `cursor_expired`; fix selectors after `invalid_cursor` or `invalid_selector`.
- Matching response surfaces — `content[]` and `structuredContent` carry the same selected data; published source text is framed as data rather than instructions.

## Getting started

Connect to the hosted instance, no install:

```sh
claude mcp add --transport http usitc-tariffs-mcp-server https://usitc-tariffs.caseyjhand.com/mcp
```

Or run it locally:

```sh
claude mcp add usitc-tariffs-mcp-server -- npx -y @cyanheads/usitc-tariffs-mcp-server
```

For other clients, add this to the MCP config file:

```json
{
  "mcpServers": {
    "usitc-tariffs-mcp-server": {
      "command": "npx",
      "args": ["-y", "@cyanheads/usitc-tariffs-mcp-server"]
    }
  }
}
```

No API key is required. For Docker or a source build, see [Running the server](#running-the-server).

## Configuration

| Variable | Description | Default |
|:---|:---|:---|
| `MCP_TRANSPORT_TYPE` | Transport: `stdio` or `http`. | `stdio` |
| `MCP_HTTP_HOST` | HTTP bind address. | `127.0.0.1` |
| `MCP_HTTP_PORT` | HTTP server port. | `3010` |
| `MCP_HTTP_ENDPOINT_PATH` | MCP endpoint path. | `/mcp` |
| `MCP_SESSION_MODE` | HTTP session mode: `stateless`, `stateful`, or `auto`. | `stateless` |
| `MCP_AUTH_MODE` | Authentication: `none`, `jwt`, or `oauth`. | `none` |
| `MCP_LOG_LEVEL` | Log level (`debug`, `info`, `warning`, `error`, etc.). | `info` |
| `LOGS_DIR` | Directory for log files (Node.js only). Relative paths resolve against the server package directory. | `<app-root>/logs` |
| `STORAGE_PROVIDER_TYPE` | Storage backend: `in-memory`, `filesystem`, `supabase`, `cloudflare-kv/r2/d1`. Tariff snapshots stay in process regardless. | `in-memory` |
| `OTEL_ENABLED` | Enable [OpenTelemetry](https://github.com/cyanheads/mcp-ts-core/tree/main/docs/telemetry). | `false` |
| `MCP_USAGE_REPORTING` | Share tool-call counts, failure categories, and latency buckets daily and at shutdown. | `false` |
| `MCP_USAGE_REPORTING_ENDPOINT` | Override the usage report receiver. | `https://telemetry.cyanheads.com/v1/reports` |
| `DO_NOT_TRACK` | Set to `1` to disable usage reports. | Unset |

Usage reports omit tool arguments, outputs, and error messages.

No server-specific environment variables are required. See [`.env.example`](./.env.example) for common framework overrides.

## Running the server

### Local development

Requires [Bun v1.4.4](https://bun.sh/) or higher (or Node.js v24+ for the published package) and network access to `hts.usitc.gov`.

```sh
git clone https://github.com/cyanheads/usitc-tariffs-mcp-server.git
cd usitc-tariffs-mcp-server
bun install
cp .env.example .env
```

No server-specific variables are required; adjust framework overrides as needed. For Streamable HTTP, run `MCP_TRANSPORT_TYPE=http MCP_HTTP_PORT=3010 bun run start:http` after building; the endpoint is `http://localhost:3010/mcp`.

- **Build and run the production version**:

  ```sh
  # One-time build
  bun run rebuild

  # Run the built server
  bun run start:http
  # or
  bun run start:stdio
  ```

- **Run checks and tests**:
  ```sh
  bun run devcheck  # Lints, formats, type-checks, and more
  bun run test      # Runs the test suite
  ```

### Docker

```sh
docker run --rm -p 3010:3010 ghcr.io/cyanheads/usitc-tariffs-mcp-server:latest
```

The image serves HTTP on port 3010 with stateless sessions and logs under `/var/log/usitc-tariffs-mcp-server`; configure authentication before exposing it publicly. For a stdio MCP client, use `"command": "docker"` with `"args": ["run", "-i", "--rm", "-e", "MCP_TRANSPORT_TYPE=stdio", "ghcr.io/cyanheads/usitc-tariffs-mcp-server:latest"]`. To build locally, run `docker build -t usitc-tariffs-mcp-server .`; add `--build-arg OTEL_ENABLED=false` to omit optional telemetry peers.

## Project structure

| Directory | Purpose |
|:---|:---|
| `src/mcp-server/tools/` | Six definitions, shared output schemas, and lossless response formatting |
| `src/services/usitc/` | Fixed-origin HTTP client, edition checks, pacing, and derived snapshots |
| `src/services/tariffs/` | Hierarchy, base-rate resolution, and argument-bound pagination |
| `src/services/reference/` | Identifier validation and edition-pinned reference decoders |
| `src/services/chapter99/` | Partial evidence indexing, selectors, and passage fragments |
| `skills/` | Agent skill shipped in the npm package, Docker image, MCPB bundle and plugins, and served over MCP |
| `tests/` | Tests and public-source fixtures mirroring `src/` |
| `docs/` | [Design contracts](./docs/design.md) and [directory tree](./docs/tree.md) |

## Development guide

See [`CLAUDE.md`](./CLAUDE.md) for development guidelines and architectural rules. The short version:

- Handlers throw, framework catches — no `try/catch` in tool logic
- Use `ctx.log` for logging and pass `ctx.signal` through to upstream work
- Register new tools in the `createApp()` array in `src/index.ts`
- Wrap external API calls: validate raw → normalize to domain type → return output schema; never fabricate missing fields
- Keep partial-coverage and country-qualification limits intact when extending the Chapter 99 evidence grammar

## Contributing

Issues are welcome. Run checks and tests before submitting:

```sh
bun run devcheck
bun run test
```

## License

This project is licensed under the Apache 2.0 License. See the [LICENSE](./LICENSE) file for details.
