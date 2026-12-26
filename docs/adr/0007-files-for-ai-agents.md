# 7. Files for AI agents

Date: 2026-12-26. Status: accepted.

The build writes `/llms.txt`, Markdown copies of ten pages in both languages, and a catalog that names the MCP server. All are static, so [ADR 1](0001-static-site-separate-mcp-worker.md) still holds: no page request reaches a Worker.

- The catalog follows Agentic Resource Discovery 1.0. That version asks new publishers for `ai-catalog.json`, while version 0.91 asked for `ard.json`. We serve one document at both addresses, because some tools still read only one of them.
- The server card is a file on the site and not at `/mcp/server-card` on the Worker. The card format allows any address, and a file cannot spend the Worker's quota.
- Calculators have no Markdown copy. Without a person's answers one would show the sample score, which an agent could repeat as the person's own.
- A Nitro middleware makes these files during the build. The published site has no server.

Cost: `lib/page-markdown.ts` writes the text of four pages a second time, outside Vue. Being listed in the catalog does not make any AI app use the server. That depends on the registries that read it.
