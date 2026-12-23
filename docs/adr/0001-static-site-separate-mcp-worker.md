# 1. Static site, separate MCP Worker

Date: 2026-12-23. Status: accepted.

The site is generated as files and served by Cloudflare static assets with no Worker script. The MCP endpoint will be its own small Worker at `/mcp`.

A single deployment would send every address without a matching file to the Worker. Bots would then spend the free daily quota, and a Worker failure could affect pages. With no script there is nothing to spend or fail.

Cost: `@nuxtjs/mcp-toolkit` runs inside a Nuxt server, so the endpoint uses the MCP SDK directly.
