# 5. The site on boarding-score.fadl.info

Date: 2026-12-24. Status: accepted. Replaces the site address in [ADR 2](0002-cloudflare-pages-free-addresses.md).

The author already owns `fadl.info`, so a subdomain costs nothing and stays ours if the hosting changes. It was chosen before search engines were let in, because moving later loses ranking.

The build names this address in canonical links, language links, share images and the sitemap. `boarding-score.pages.dev` keeps working, with a header that keeps it out of search results. The MCP server stays on `workers.dev`.
