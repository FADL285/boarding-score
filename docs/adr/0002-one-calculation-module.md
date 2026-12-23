# 2. One calculation module

Date: 2026-12-23. Status: accepted.

Pages, written explanations, prepared prompts and MCP tools all read the result of one framework-free module in `lib/`. None of them calculates a point. The module returns message ids, never display text, so both languages stay in the locale files.

Its types and rules are in the [spec](../spec.md#calculation-module).
