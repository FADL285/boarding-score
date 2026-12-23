# AI key storage and accounts

Label: wayfinder:grilling
Status: closed
Blocked by: none

## Question

Are there user accounts in v1, and where is a user's API key kept?

## Answer so far (2026-12-23)

No accounts in v1.

## Key storage

The key stays in the visitor's browser and goes straight to the provider they chose, never to our server. It is their key on their device, so nobody else sees it. The real risk is a malicious script on our page, so: no third-party scripts, a strict Content Security Policy, session-only storage by default with an opt-in to remember, a delete button, and advice to set a spending limit.

Fadl agreed in round 4.
