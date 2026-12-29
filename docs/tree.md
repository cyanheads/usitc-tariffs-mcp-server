# usitc-tariffs-mcp-server - Directory Structure

Generated on: 2026-12-29 04:44:09

```text
usitc-tariffs-mcp-server/
├── .claude-plugin/
│   └── plugin.json
├── .codex-plugin/
│   ├── mcp.json
│   └── plugin.json
├── .github/
│   ├── ISSUE_TEMPLATE/
│   │   ├── bug_report.yml
│   │   ├── config.yml
│   │   └── feature_request.yml
│   ├── workflows/
│   │   └── codeql.yml
│   ├── CODE_OF_CONDUCT.md
│   ├── CONTRIBUTING.md
│   ├── FUNDING.yml
│   └── SECURITY.md
├── .vscode/
│   ├── extensions.json
│   └── settings.json
├── changelog/
│   ├── 0.1.x/
│   ├── 0.2.x/
│   ├── 0.3.x/
│   ├── 0.4.x/
│   ├── 0.5.x/
│   └── template.md
├── docs/
│   └── design.md
├── framework-skills/
│   ├── add-app-tool/
│   │   └── SKILL.md
│   ├── add-prompt/
│   │   └── SKILL.md
│   ├── add-resource/
│   │   └── SKILL.md
│   ├── add-service/
│   │   └── SKILL.md
│   ├── add-skill/
│   │   └── SKILL.md
│   ├── add-test/
│   │   └── SKILL.md
│   ├── add-tool/
│   │   └── SKILL.md
│   ├── api-auth/
│   │   └── SKILL.md
│   ├── api-canvas/
│   │   └── SKILL.md
│   ├── api-config/
│   │   └── SKILL.md
│   ├── api-context/
│   │   └── SKILL.md
│   ├── api-errors/
│   │   └── SKILL.md
│   ├── api-linter/
│   │   └── SKILL.md
│   ├── api-mirror/
│   │   └── SKILL.md
│   ├── api-services/
│   │   ├── references/
│   │   │   ├── graph.md
│   │   │   ├── llm.md
│   │   │   └── speech.md
│   │   └── SKILL.md
│   ├── api-telemetry/
│   │   └── SKILL.md
│   ├── api-testing/
│   │   └── SKILL.md
│   ├── api-utils/
│   │   ├── references/
│   │   │   ├── formatting.md
│   │   │   ├── parsing.md
│   │   │   └── security.md
│   │   └── SKILL.md
│   ├── api-workers/
│   │   └── SKILL.md
│   ├── code-simplifier/
│   │   └── SKILL.md
│   ├── design-mcp-server/
│   │   └── SKILL.md
│   ├── field-test/
│   │   └── SKILL.md
│   ├── git-wrapup/
│   │   └── SKILL.md
│   ├── maintenance/
│   │   └── SKILL.md
│   ├── orchestrations/
│   │   ├── workflows/
│   │   │   ├── field-test-fix.md
│   │   │   ├── fix-wrapup-release.md
│   │   │   ├── greenfield-build.md
│   │   │   └── maintenance-release.md
│   │   └── SKILL.md
│   ├── polish-docs-meta/
│   │   ├── references/
│   │   │   ├── agent-protocol.md
│   │   │   ├── package-meta.md
│   │   │   ├── readme.md
│   │   │   └── server-json.md
│   │   └── SKILL.md
│   ├── release-and-publish/
│   │   └── SKILL.md
│   ├── release-pr-review/
│   │   └── SKILL.md
│   ├── report-issue-framework/
│   │   └── SKILL.md
│   ├── report-issue-local/
│   │   └── SKILL.md
│   ├── security-pass/
│   │   └── SKILL.md
│   ├── setup/
│   │   └── SKILL.md
│   ├── techniques/
│   │   ├── references/
│   │   │   └── outline-on-overflow.md
│   │   └── SKILL.md
│   └── tool-defs-analysis/
│       └── SKILL.md
├── scripts/
│   ├── build-changelog.ts
│   ├── build.ts
│   ├── check-dependency-specifiers.ts
│   ├── check-docs-sync.ts
│   ├── check-framework-antipatterns.ts
│   ├── check-skill-versions.ts
│   ├── check-skills-sync.ts
│   ├── clean-mcpb.ts
│   ├── clean.ts
│   ├── devcheck.ts
│   ├── install-otel.ts
│   ├── lint-mcp.ts
│   ├── lint-packaging.ts
│   ├── list-skills.ts
│   ├── release-github.ts
│   ├── tree.ts
│   ├── verify-chapter99.ts
│   ├── verify-general-note-3.ts
│   ├── verify-pdfs.ts
│   └── verify-statistical-notes.ts
├── skills/
│   └── usitc-tariffs-guide/
│       └── SKILL.md
├── src/
│   ├── mcp-server/
│   │   ├── prompts/
│   │   │   └── definitions/
│   │   ├── resources/
│   │   │   └── definitions/
│   │   └── tools/
│   │       ├── definitions/
│   │       │   ├── browse-chapter.tool.ts
│   │       │   ├── check-additional-duties.tool.ts
│   │       │   ├── get-general-note.tool.ts
│   │       │   ├── get-heading.tool.ts
│   │       │   ├── list-reference.tool.ts
│   │       │   ├── lookup-duty-rate.tool.ts
│   │       │   └── search-hts.tool.ts
│   │       ├── additional-duties-schemas.ts
│   │       ├── reply.ts
│   │       └── schemas.ts
│   ├── services/
│   │   ├── chapter99/
│   │   │   ├── additional-duties-service.ts
│   │   │   ├── chapter99-context.ts
│   │   │   ├── chapter99-index.ts
│   │   │   ├── chapter99-passages.ts
│   │   │   ├── containing-headings.ts
│   │   │   └── country-headings.ts
│   │   ├── reference/
│   │   │   ├── change-record.ts
│   │   │   ├── chapter-data.ts
│   │   │   ├── iso-countries.ts
│   │   │   ├── list-changes.ts
│   │   │   ├── program-data.ts
│   │   │   ├── reference-service.ts
│   │   │   └── statistical-units.ts
│   │   ├── tariffs/
│   │   │   ├── chapter-note-document.ts
│   │   │   ├── chapter-notes-service.ts
│   │   │   ├── general-note-search.ts
│   │   │   ├── general-note-service.ts
│   │   │   ├── heading-tree.ts
│   │   │   ├── pagination.ts
│   │   │   ├── rank-search-rows.ts
│   │   │   └── tariff-service.ts
│   │   └── usitc/
│   │       ├── types.ts
│   │       ├── user-agent.ts
│   │       └── usitc-service.ts
│   └── index.ts
├── tests/
│   ├── fixtures/
│   │   ├── chapter99/
│   │   │   └── official-structure.ts
│   │   ├── tariffs/
│   │   │   └── base-rows.ts
│   │   ├── pdf.ts
│   │   └── tool-harness.ts
│   ├── fuzz/
│   ├── integration/
│   ├── mcp-server/
│   │   └── tools/
│   │       └── definitions/
│   │           ├── base-tools.test.ts
│   │           ├── browse-chapter-notes.tool.test.ts
│   │           ├── change-record.tool.test.ts
│   │           ├── check-additional-duties.tool.test.ts
│   │           ├── get-general-note.tool.test.ts
│   │           ├── operation-deadline.test.ts
│   │           ├── pdf-errors.test.ts
│   │           └── search-punctuation.test.ts
│   ├── prompts/
│   ├── resources/
│   ├── scripts/
│   │   ├── clean-mcpb.test.ts
│   │   ├── verify-chapter99.test.ts
│   │   └── verify-general-note-3.test.ts
│   ├── services/
│   │   ├── chapter99/
│   │   │   ├── chapter99-index.test.ts
│   │   │   └── containing-headings.test.ts
│   │   ├── reference/
│   │   │   ├── general-note-follow-ups.test.ts
│   │   │   ├── input-patterns.test.ts
│   │   │   └── reference-service.test.ts
│   │   ├── tariffs/
│   │   │   ├── general-note-search.test.ts
│   │   │   ├── heading-tree.test.ts
│   │   │   ├── pagination.test.ts
│   │   │   └── reply-node.test.ts
│   │   └── usitc/
│   │       ├── pdf-requests.test.ts
│   │       ├── user-agent.test.ts
│   │       └── usitc-service.test.ts
│   ├── skills/
│   │   └── published-skills.test.ts
│   ├── smoke/
│   ├── tools/
│   └── index.test.ts
├── .dockerignore
├── .env.example
├── .gitattributes
├── .gitignore
├── .mcpbignore
├── AGENTS.md
├── biome.json
├── bun.lock
├── bunfig.toml
├── CHANGELOG.md
├── CITATION.cff
├── CLAUDE.md
├── devcheck.config.json
├── Dockerfile
├── LICENSE
├── manifest.json
├── mcp.json
├── package.json
├── plugin.json
├── README.md
├── server.json
├── tsconfig.build.json
├── tsconfig.json
├── tsconfig.scripts.json
└── vitest.config.ts
```

_Note: This tree excludes files and directories matched by .gitignore and default patterns._
