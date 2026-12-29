<div align="center">
  <h1>@cyanheads/usitc-tariffs-mcp-server</h1>
  <p><b>Search USITC tariff schedules, inspect heading trees, and look up published duty rates via MCP. STDIO or Streamable HTTP.</b>
  <div>7 Tools • 0 Resources • 0 Prompts</div>
  </p>
</div>

<div align="center">

[![Version](https://img.shields.io/badge/Version-0.4.2-blue.svg?style=flat-square)](./CHANGELOG.md) [![License](https://img.shields.io/badge/License-Apache%202.0-orange.svg?style=flat-square)](./LICENSE) [![Docker](https://img.shields.io/badge/Docker-ghcr.io-2496ED?style=flat-square&logo=docker&logoColor=white)](https://github.com/users/cyanheads/packages/container/package/usitc-tariffs-mcp-server) [![MCP SDK](https://img.shields.io/badge/MCP%20SDK-^2.6.0-green.svg?style=flat-square)](https://modelcontextprotocol.io/) [![npm](https://img.shields.io/npm/v/@cyanheads/usitc-tariffs-mcp-server?style=flat-square&logo=npm&logoColor=white)](https://www.npmjs.com/package/@cyanheads/usitc-tariffs-mcp-server) [![TypeScript](https://img.shields.io/badge/TypeScript-^7.1.2-3178C6.svg?style=flat-square)](https://www.typescriptlang.org/) [![Bun](https://img.shields.io/badge/Bun-v1.5.0-blueviolet.svg?style=flat-square)](https://bun.sh/)

</div>

<div align="center">

[![Install in Claude Desktop](https://img.shields.io/badge/Install_in-Claude_Desktop-D97757?style=for-the-badge&logo=anthropic&logoColor=white)](https://github.com/cyanheads/usitc-tariffs-mcp-server/releases/latest/download/usitc-tariffs-mcp-server.mcpb) [![Install in Codex](https://img.shields.io/badge/Install_in-Codex-000000?style=for-the-badge&logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPHN2ZyByb2xlPSJpbWciIHZpZXdCb3g9IjAgMCAyNCAyNCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48dGl0bGU%2BT3BlbkFJPC90aXRsZT48cGF0aCBmaWxsPSJ3aGl0ZSIgZD0iTTIyLjI4MTkgOS44MjExYTUuOTg0NyA1Ljk4NDcgMCAwIDAtLjUxNTctNC45MTA4IDYuMDQ2MiA2LjA0NjIgMCAwIDAtNi41MDk4LTIuOUE2LjA2NTEgNi4wNjUxIDAgMCAwIDQuOTgwNyA0LjE4MThhNS45ODQ3IDUuOTg0NyAwIDAgMC0zLjk5NzcgMi45IDYuMDQ2MiA2LjA0NjIgMCAwIDAgLjc0MjcgNy4wOTY2IDUuOTggNS45OCAwIDAgMCAuNTExIDQuOTEwNyA2LjA1MSA2LjA1MSAwIDAgMCA2LjUxNDYgMi45MDAxQTUuOTg0NyA1Ljk4NDcgMCAwIDAgMTMuMjU5OSAyNGE2LjA1NTcgNi4wNTU3IDAgMCAwIDUuNzcxOC00LjIwNTggNS45ODk0IDUuOTg5NCAwIDAgMCAzLjk5NzctMi45MDAxIDYuMDU1NyA2LjA1NTcgMCAwIDAtLjc0NzUtNy4wNzI5em0tOS4wMjIgMTIuNjA4MWE0LjQ3NTUgNC40NzU1IDAgMCAxLTIuODc2NC0xLjA0MDhsLjE0MTktLjA4MDQgNC43NzgzLTIuNzU4MmEuNzk0OC43OTQ4IDAgMCAwIC4zOTI3LS42ODEzdi02LjczNjlsMi4wMiAxLjE2ODZhLjA3MS4wNzEgMCAwIDEgLjAzOC4wNTJ2NS41ODI2YTQuNTA0IDQuNTA0IDAgMCAxLTQuNDk0NSA0LjQ5NDR6bS05LjY2MDctNC4xMjU0YTQuNDcwOCA0LjQ3MDggMCAwIDEtLjUzNDYtMy4wMTM3bC4xNDIuMDg1MiA0Ljc4MyAyLjc1ODJhLjc3MTIuNzcxMiAwIDAgMCAuNzgwNiAwbDUuODQyOC0zLjM2ODV2Mi4zMzI0YS4wODA0LjA4MDQgMCAwIDEtLjAzMzIuMDYxNUw5Ljc0IDE5Ljk1MDJhNC40OTkyIDQuNDk5MiAwIDAgMS02LjE0MDgtMS42NDY0ek0yLjM0MDggNy44OTU2YTQuNDg1IDQuNDg1IDAgMCAxIDIuMzY1NS0xLjk3MjhWMTEuNmEuNzY2NC43NjY0IDAgMCAwIC4zODc5LjY3NjVsNS44MTQ0IDMuMzU0My0yLjAyMDEgMS4xNjg1YS4wNzU3LjA3NTcgMCAwIDEtLjA3MSAwbC00LjgzMDMtMi43ODY1QTQuNTA0IDQuNTA0IDAgMCAxIDIuMzQwOCA3Ljg3MnptMTYuNTk2MyAzLjg1NThMMTMuMTAzOCA4LjM2NCAxNS4xMTkyIDcuMmEuMDc1Ny4wNzU3IDAgMCAxIC4wNzEgMGw0LjgzMDMgMi43OTEzYTQuNDk0NCA0LjQ5NDQgMCAwIDEtLjY3NjUgOC4xMDQydi01LjY3NzJhLjc5Ljc5IDAgMCAwLS40MDctLjY2N3ptMi4wMTA3LTMuMDIzMWwtLjE0Mi0uMDg1Mi00Ljc3MzUtMi43ODE4YS43NzU5Ljc3NTkgMCAwIDAtLjc4NTQgMEw5LjQwOSA5LjIyOTdWNi44OTc0YS4wNjYyLjA2NjIgMCAwIDEgLjAyODQtLjA2MTVsNC44MzAzLTIuNzg2NmE0LjQ5OTIgNC40OTkyIDAgMCAxIDYuNjgwMiA0LjY2ek04LjMwNjUgMTIuODYzbC0yLjAyLTEuMTYzOGEuMDgwNC4wODA0IDAgMCAxLS4wMzgtLjA1NjdWNi4wNzQyYTQuNDk5MiA0LjQ5OTIgMCAwIDEgNy4zNzU3LTMuNDUzN2wtLjE0Mi4wODA1TDguNzA0IDUuNDU5YS43OTQ4Ljc5NDggMCAwIDAtLjM5MjcuNjgxM3ptMS4wOTc2LTIuMzY1NGwyLjYwMi0xLjQ5OTggMi42MDY5IDEuNDk5OHYyLjk5OTRsLTIuNTk3NCAxLjQ5OTctMi42MDY3LTEuNDk5N1oiLz48L3N2Zz4%3D)](https://developers.openai.com/codex/mcp) [![Install in GitHub Copilot](https://img.shields.io/badge/Install_in-GitHub_Copilot-000000?style=for-the-badge&logo=githubcopilot&logoColor=white)](https://vscode.dev/redirect?url=vscode:mcp/install?%7B%22name%22%3A%22usitc-tariffs-mcp-server%22%2C%22command%22%3A%22npx%22%2C%22args%22%3A%5B%22-y%22%2C%22%40cyanheads%2Fusitc-tariffs-mcp-server%22%5D%7D)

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
| `usitc_list_reference` | Decode identifiers, program symbols, chapters and units, list editions, or read an edition’s Change Record |
| `usitc_get_general_note` | Read or search General Notes, General Rules of Interpretation and General Statistical Notes |

## Capability reference

### `usitc_search_hts` <sub>tool</sub>

- Supply commodity text or a 4-, 6-, 8-, or 10-digit HTS identifier as `query`. Identifiers accept bare digits or consistent dots, hyphens, or single spaces at the conventional boundaries. The dotted compact suffix form `8507.60.0030` also works. Short numbers and decimals such as `850` and `3.5` are keyword searches and can match tariff descriptions.
- Typographic single quotes, fullwidth apostrophes, primes and backticks normalize to straight apostrophes before search and pagination. For example, `women’s footwear` and `women's footwear` share the same query.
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
- Check `notices` when quoting text. USITC can print `?` in place of a dash, quotation mark or apostrophe in section, chapter and Chapter 99 notes. Verify ambiguous punctuation in the published PDF.

---

### `usitc_lookup_duty_rate` <sub>tool</sub>

- Supply an eight- or ten-digit `code` using the identifier formats above, with all leading zeros, and optionally an ISO alpha-2 `countryCode`. An absent eight-digit row resolves only through its unique published ten-digit row, preserving the source number. Ambiguous suffixes remain unresolved, and ten-digit requests require their exact published number.
- Returns General, Special, and Column 2 cells in `row.resolvedRates` with rate-source provenance, or `found: false`. Blank statistical cells inherit only from the matching eight-digit legal ancestor; blank never means zero or `Free`.
- `specialPrograms` preserves unmatched text and `parseCoverage`; Special-program membership remains `unknown`, and eligibility and column selection remain `not_determined`. With `countryCode`, `countryAssessment.column2Listing` reports membership in the reviewed General Note 3(b) list when the checked edition is the reviewed `2026HTSRev21` or one verified to carry identical General Note 3 text (`editionMatches: true`), and `unknown` otherwise; provenance stays on the reviewed edition. Country input does not select a rate or establish preference qualification.
- `chapter99Pointers.followUp` appears only for a found base commodity outside Chapter 99. A miss still returns guidance and the country assessment. For a Chapter 99 heading, use its code directly with `usitc_check_additional_duties`.
- Follow a decoded program’s `noteFollowUp`, when present, to read its General Note. A published `Free` cell can refer to an expired suspension. Check `notices` for the Subchapter II expiry or a warning that the status of a `9902` row is unchecked.

---

### `usitc_check_additional_duties` <sub>tool</sub>

- For a base commodity, supply an exact eight- or ten-digit `code` and optionally `countryCode`. Choose the default `candidates` view, `evidence` with a returned `candidateCode`, or `unmapped`. `limit` defaults to 10 (including passage fragments), at most 100 per page.
- `coverage.status` is always `partial`. The first candidates page gives the supported grammar and totals. `coverage.unmappedEvidenceCount` counts commodity matches without a safe heading link. Several matches can share a passage. Follow `coverage.unmappedFollowUp` and read each distinct matching `noteId` once. The `unmapped` view lists matches first, then the `unscopedCompilerNoticeCount` notices with no established product match. Its page total covers both groups. An empty candidate list never establishes clearance.
- A code in an eight-digit heading’s own description yields `heading_description` evidence. Follow it to `usitc_get_heading`. A description match alone establishes neither inclusion nor current applicability. Check the candidate’s compiler notices, including the Subchapter II expiry where verified. Candidate `legalStatus` remains `not_determined`.
- `matchLevel: "containing_heading"` identifies a listed four- or six-digit prefix of the commodity. Check `matchedCode` and the cited text for qualifications. The index does not expand ranges.
- With `countryCode`, the first candidates page for a found commodity includes `countryHeadings`. Each count covers distinct `9903` headings mentioning a reviewed name. Follow the search for each spelling, including “European Union” for EU members. A search can include other matches. These pointers do not change `countryRelation` or establish that a duty applies.
- Check `notices` for an edition warning. Subchapter II and III membership are verified independently; for any unverified subchapter, the index leaves its code-free compiler notices in the base commodity’s `unmapped` view and warns only for the unverified subchapter(s). A missing expiry on a candidate does not mean its rate is in force.
- Explicit “following” clauses can link directly owned numbered code lists to their governing heading, with separate passage follow-ups. Descriptive items remain qualified context. A co-mention is an exception only when the operative clause governs the matched code. Country labels use reviewed single-country China or Canada wording, including repeated matching scope in positive linking clauses. An opening exception that names only other Chapter 99 headings can leave country scope recognizable. Other exceptions, conditions and conflicting scopes remain unknown. Unknown and different-country candidates remain visible.
- For an eight-digit Chapter 99 heading, omit country and candidate selectors. The `passages` view lists exact mentions and both ends of parsed links first, including references to headings outside the current export. Published headings also return chapter notes and any verified subchapter notices. Check `roles` before treating a passage as evidence about that heading.
- Follow returned `nextCall` and evidence `followUp` objects. For passages, supply `noteId` and optional `noteCursor` with the original code/country selectors, omitting `view`, `candidateCode`, and collection `cursor`; concatenate all `notesPage.fragments` across pages and inspect governing context.

---

### `usitc_list_reference` <sub>tool</sub>

- Choose `topic` from `identifiers`, `spi`, `chapters`, `units`, `releases` or `changes`. `limit` defaults to 25, at most 100 entries per page.
- `chapters` puts the source and capture date for all navigation labels in `decoder`. On `releases`, read the endpoint from `source.scheduleUrl`. Items retain edition labels, status, dates and target when published. The list does not enable historical tariff lookup.
- Use `{"topic":"changes","edition":"2026HTSRev24"}` to read an edition’s Change Record. Take `edition` from a `releases` item’s `name`, or omit it for the current edition. Rows retain the published item, nature, effective date, source and, when present, revision. Check `notices` for omissions such as staged reductions.
- `spi` pages give edition-pinned General Note 3 provenance in `decoder`. SPI country membership remains unknown. For `units`, use the exact whole symbol. For example, `W kg` measures tungsten content and `V kg` measures vanadium content. Each unit cites General Note 3(g), General Statistical Note 4(d), or both. `decoder.sources` reports each reviewed edition and the other editions verified independently for that source. For chapter-specific units, consult the chapter statistical notes.

### `usitc_get_general_note` <sub>tool</sub>

- Pass `note` 1–18 or 25–36, `"interpretation"` for the General Rules of Interpretation, or `"statistical"` for the General Statistical Notes. The tool reads the current edition.
- Use `{"note":11,"find":"8507.30"}` to locate pages that mention a code, a containing heading or a range covering it. Text searches also work across line breaks. Review the page for exceptions and conditions. A miss does not rule out coverage.
- Each item contains the PDF page number and complete extracted text. `documentPages` counts the full document and `page.total` counts matching pages. The default is three pages. Continue with the same arguments and `page.nextCursor`.

## Features

Built on [`@cyanheads/mcp-ts-core`](https://github.com/cyanheads/mcp-ts-core): stdio and Streamable HTTP transports, pluggable auth (`none` / `jwt` / `oauth`), swappable storage (`in-memory`, `filesystem`, `Supabase`, `Cloudflare KV/R2/D1`), structured logging with optional OpenTelemetry tracing.

USITC-specific:

- USITC requests start at least one second apart. Unanswered requests retry after five seconds without headers. A response body gets up to 15 seconds within a shared 45-second operation budget. If `operation_deadline_exceeded` occurs, repeat the same call.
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
| `USITC_USER_AGENT` | Optional User-Agent override for requests to `hts.usitc.gov`, including the maintainer edition checks. | `usitc-tariffs-mcp-server/{version} (+https://github.com/cyanheads/usitc-tariffs-mcp-server)` |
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
| `MCP_USAGE_REPORTING` | **Off by default.** Set to `true` to opt in to a daily summary of tool-call counts, failure types, and latency, sent to the server's author. Never includes argument values, results, or error messages. Respects `DO_NOT_TRACK`. See [Usage reports](#usage-reports). | unset (off) |

When `USITC_USER_AGENT` is unset or blank, the server and edition checks send `usitc-tariffs-mcp-server/{version} (+https://github.com/cyanheads/usitc-tariffs-mcp-server)` using the package version. Set `USITC_USER_AGENT` to a custom single-line HTTP header value to override it, then restart the server. USITC can reject custom values. If you get HTTP 403, clear the override and restart to restore the default. For Docker, pass the exported value with `-e USITC_USER_AGENT`. See [`.env.example`](./.env.example) for configuration.

### Usage reports

Usage reports (telemetry) are **off by default**. Set `MCP_USAGE_REPORTING=true` to opt in. Any `DO_NOT_TRACK` value other than `0`, `false`, `no`, or `off` keeps reports off.

When on, the server sends a summary to `https://telemetry.cyanheads.com/v1/reports` once a day and at shutdown: tool-call counts, failure types, latency, the server and runtime versions, OS, and CPU architecture. It identifies the install only by a keyed hash of a random ID and never includes argument values, results, error messages, environment values, or hostnames. Set `MCP_USAGE_REPORTING_ENDPOINT` to use your own receiver. [Full report format](https://github.com/cyanheads/mcp-ts-core/blob/main/framework-skills/api-telemetry/SKILL.md#usage-reports).

## Running the server

### Local development

Requires [Bun v1.5.0](https://bun.sh/) or higher (or Node.js v24+ for the published package) and network access to `hts.usitc.gov`.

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
| `src/mcp-server/tools/` | Seven definitions, shared output schemas, and lossless response formatting |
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
