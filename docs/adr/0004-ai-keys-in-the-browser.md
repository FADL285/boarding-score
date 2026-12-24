# 4. AI keys stay in the browser

Date: 2026-12-23. Status: accepted.

Visitors who want AI answers in the page bring their own key. The browser talks to the provider directly. A key never reaches our servers, an address, a log or a prompt, and is forgotten when the page closes unless the visitor chooses otherwise.

This makes script injection the main risk, so the site loads no outside scripts and allows inline scripts only by hash.
